const express = require("express");
const pool = require("../db");
const { authenticateToken, authorizeRoles } = require("../middleware/auth");

const allowedApplianceTypes = [
  "REFRIGERATOR",
  "WASHING_MACHINE",
  "DISHWASHER",
  "DRYER",
  "OVEN",
  "FREEZER",
];

// Usklajeno z enumom request_status v db/init.sql.
const allowedStatuses = ["NEW", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"];

const router = express.Router();

router.post(
  "/",
  authenticateToken,
  authorizeRoles("CUSTOMER"),
  async (req, res) => {
    const { title, description, applianceType, brand, model } = req.body;

    if (!title || !description || !applianceType || !brand || !model) {
      return res.status(400).json({
        message: "Vsa polja so obvezna.",
      });
    }

    if (!allowedApplianceTypes.includes(applianceType)) {
      return res.status(400).json({
        message: "Neveljavna vrsta aparata.",
      });
    }

    try {
      // Zahtevek in prvi vnos zgodovine (NULL -> NEW) v enem stavku – oba ali nobeden.
      const result = await pool.query(
        `
        WITH new_request AS (
          INSERT INTO service_requests (
            title,
            description,
            appliance_type,
            brand,
            model,
            customer_id
          )
          VALUES ($1, $2, $3, $4, $5, $6)
          RETURNING *
        ), history AS (
          INSERT INTO service_history (
            old_status,
            new_status,
            service_request_id,
            user_id
          )
          SELECT NULL, new_request.status, new_request.id, new_request.customer_id
          FROM new_request
        )
        SELECT * FROM new_request
        `,
        [
          title,
          description || null,
          applianceType,
          brand || null,
          model || null,
          req.user.id,
        ],
      );

      return res.status(201).json({
        message: "Servisni zahtevek je bil uspešno ustvarjen.",
        request: result.rows[0],
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        message: "Napaka pri ustvarjanju servisnega zahtevka.",
      });
    }
  },
);

router.get(
  "/",
  authenticateToken,
  authorizeRoles("CUSTOMER", "TECHNICIAN", "ADMIN"),
  async (req, res) => {
    // Prazen ?status= pomeni brez filtra; ponovljen parameter (seznam) ni dovoljen.
    const { status } = req.query;
    const statusFilter = status === "" ? undefined : status;

    if (statusFilter !== undefined && !allowedStatuses.includes(statusFilter)) {
      return res.status(400).json({
        message: "Neveljaven status.",
      });
    }

    try {
      let query = `
        SELECT
          id,
          title,
          description,
          appliance_type,
          brand,
          model,
          status,
          created_at,
          updated_at,
          customer_id,
          technician_id
        FROM service_requests
      `;

      // V SQL se lepijo samo oznake parametrov ($1, $2), vrednosti gredo v values.
      const conditions = [];
      const values = [];

      if (req.user.role === "CUSTOMER") {
        values.push(req.user.id);
        conditions.push(`customer_id = $${values.length}`);
      }

      if (req.user.role === "TECHNICIAN") {
        values.push(req.user.id);
        conditions.push(`technician_id = $${values.length}`);
      }

      if (statusFilter) {
        values.push(statusFilter);
        conditions.push(`status = $${values.length}`);
      }

      if (conditions.length > 0) {
        query += ` WHERE ${conditions.join(" AND ")}`;
      }

      query += " ORDER BY created_at DESC";
      const result = await pool.query(query, values);
      return res.status(200).json({
        requests: result.rows,
      });
    } catch (error) {
      console.error(error);
      return res.status(500).json({
        message: "Napaka pri pridobivanju servisnih zahtevkov.",
      });
    }
  },
);

router.patch(
  "/:id/assign",
  authenticateToken,
  authorizeRoles("ADMIN"),
  async (req, res) => {
    const requestId = req.params.id;
    const { technicianId, comment } = req.body;

    if (!technicianId) {
      return res.status(400).json({
        message: "Serviser mora biti izbran.",
      });
    }

    try {
      const technicianResult = await pool.query(
        `
        SELECT id, role
        FROM users
        WHERE id = $1
        `,
        [technicianId],
      );

      if (technicianResult.rows.length === 0) {
        return res.status(404).json({
          message: "Serviser ne obstaja.",
        });
      }

      const technician = technicianResult.rows[0];

      if (technician.role !== "TECHNICIAN") {
        return res.status(400).json({
          message: "Izbrani uporabnik ni serviser.",
        });
      }

      // Prejšnji status, posodobitev in vnos zgodovine v enem stavku. Vsi deli CTE vidijo
      // isti posnetek baze, zato old.status vsebuje status pred posodobitvijo.
      const requestResult = await pool.query(
        `
        WITH old AS (
          SELECT id, status
          FROM service_requests
          WHERE id = $2
        ), updated AS (
          UPDATE service_requests sr
          SET
            technician_id = $1,
            status = 'ASSIGNED',
            updated_at = CURRENT_TIMESTAMP
          FROM old
          WHERE sr.id = old.id
          RETURNING sr.*
        ), history AS (
          INSERT INTO service_history (
            old_status,
            new_status,
            comment,
            service_request_id,
            user_id
          )
          SELECT old.status, 'ASSIGNED'::request_status, $3, old.id, $4
          FROM old
        )
        SELECT * FROM updated
        `,
        [technicianId, requestId, comment?.trim() || null, req.user.id],
      );

      if (requestResult.rows.length === 0) {
        return res.status(404).json({
          message: "Servisni zahtevek ne obstaja.",
        });
      }

      return res.status(200).json({
        message: "Servisni zahtevek je bil uspešno dodeljen serviserju.",
        request: requestResult.rows[0],
      });
    } catch (error) {
      console.error(error);
      return res.status(500).json({
        message: "Napaka pri dodeljevanju servisnega zahtevka.",
      });
    }
  },
);

router.get(
  "/:id/history",
  authenticateToken,
  authorizeRoles("CUSTOMER", "TECHNICIAN", "ADMIN"),
  async (req, res) => {
    const requestId = req.params.id;

    try {
      // Dostop je enak kot pri GET /:id. Ločena poizvedba loči "ni dostopa" (404)
      // od zahtevka brez vnosov (200 s praznim seznamom).
      let accessQuery = `
        SELECT id
        FROM service_requests
        WHERE id = $1
      `;

      const accessValues = [requestId];

      if (req.user.role === "CUSTOMER") {
        accessQuery += " AND customer_id = $2";
        accessValues.push(req.user.id);
      }

      if (req.user.role === "TECHNICIAN") {
        accessQuery += " AND technician_id = $2";
        accessValues.push(req.user.id);
      }

      const accessResult = await pool.query(accessQuery, accessValues);

      if (accessResult.rows.length === 0) {
        return res.status(404).json({
          message: "Servisni zahtevek ne obstaja ali nimate dostopa.",
        });
      }

      const historyResult = await pool.query(
        `
        SELECT
          h.id,
          h.old_status,
          h.new_status,
          h.comment,
          h.created_at,
          u.first_name AS user_first_name,
          u.last_name AS user_last_name,
          u.role AS user_role
        FROM service_history h
        JOIN users u ON u.id = h.user_id
        WHERE h.service_request_id = $1
        ORDER BY h.created_at ASC, h.id ASC
        `,
        [requestId],
      );

      return res.status(200).json({
        history: historyResult.rows,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        message: "Napaka pri pridobivanju zgodovine servisnega zahtevka.",
      });
    }
  },
);

router.get(
  "/:id",
  authenticateToken,
  authorizeRoles("CUSTOMER", "TECHNICIAN", "ADMIN"),
  async (req, res) => {
    const requestId = req.params.id;

    try {
      let query = `
        SELECT
          id,
          title,
          description,
          appliance_type,
          brand,
          model,
          status,
          created_at,
          updated_at,
          customer_id,
          technician_id
        FROM service_requests
        WHERE id = $1
      `;

      const values = [requestId];

      if (req.user.role === "CUSTOMER") {
        query += " AND customer_id = $2";
        values.push(req.user.id);
      }

      if (req.user.role === "TECHNICIAN") {
        query += " AND technician_id = $2";
        values.push(req.user.id);
      }

      const result = await pool.query(query, values);

      if (result.rows.length === 0) {
        return res.status(404).json({
          message: "Servisni zahtevek ne obstaja ali nimate dostopa.",
        });
      }

      return res.status(200).json({
        request: result.rows[0],
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        message: "Napaka pri pridobivanju servisnega zahtevka.",
      });
    }
  },
);

router.patch(
  "/:id/status",
  authenticateToken,
  authorizeRoles("TECHNICIAN", "ADMIN"),
  async (req, res) => {
    const requestId = req.params.id;
    const { status, comment } = req.body;

    if (!status) {
      return res.status(400).json({
        message: "Novi status je obvezen.",
      });
    }

    try {
      const requestResult = await pool.query(
        `
        SELECT
          id,
          status,
          technician_id
        FROM service_requests
        WHERE id = $1
        `,
        [requestId],
      );

      if (requestResult.rows.length === 0) {
        return res.status(404).json({
          message: "Servisni zahtevek ne obstaja.",
        });
      }

      const serviceRequest = requestResult.rows[0];

      if (
        req.user.role === "TECHNICIAN" &&
        serviceRequest.technician_id !== req.user.id
      ) {
        return res.status(403).json({
          message: "Ta servisni zahtevek vam ni dodeljen.",
        });
      }

      let transitionAllowed = false;

      // TECHNICIAN: ASSIGNED -> IN_PROGRESS
      if (
        req.user.role === "TECHNICIAN" &&
        serviceRequest.status === "ASSIGNED" &&
        status === "IN_PROGRESS"
      ) {
        transitionAllowed = true;
      }

      // TECHNICIAN: IN_PROGRESS -> RESOLVED
      if (
        req.user.role === "TECHNICIAN" &&
        serviceRequest.status === "IN_PROGRESS" &&
        status === "RESOLVED"
      ) {
        if (!comment || comment.trim() === "") {
          return res.status(400).json({
            message: "Zaključni komentar je obvezen.",
          });
        }

        transitionAllowed = true;
      }

      // ADMIN: RESOLVED -> CLOSED
      if (
        req.user.role === "ADMIN" &&
        serviceRequest.status === "RESOLVED" &&
        status === "CLOSED"
      ) {
        transitionAllowed = true;
      }

      if (!transitionAllowed) {
        return res.status(400).json({
          message: "Ta sprememba statusa ni dovoljena.",
        });
      }

      // Posodobitev statusa in vnos zgodovine v enem stavku – vedno, tudi brez komentarja.
      const updatedRequest = await pool.query(
        `
        WITH updated AS (
          UPDATE service_requests
          SET
            status = $1,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = $2
          RETURNING *
        ), history AS (
          INSERT INTO service_history (
            old_status,
            new_status,
            comment,
            service_request_id,
            user_id
          )
          SELECT $3::request_status, updated.status, $4, updated.id, $5
          FROM updated
        )
        SELECT * FROM updated
        `,
        [
          status,
          requestId,
          serviceRequest.status,
          comment?.trim() || null,
          req.user.id,
        ],
      );

      return res.status(200).json({
        message: "Status servisnega zahtevka je bil uspešno spremenjen.",
        request: updatedRequest.rows[0],
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        message: "Napaka pri spreminjanju statusa servisnega zahtevka.",
      });
    }
  },
);

module.exports = router;
