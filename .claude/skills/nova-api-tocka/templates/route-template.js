// Predloga za novo ruto. Preimenuj nadomestna imena (sub-path, fieldName, resource,
// besedila "...") glede na nalogo in odstrani nepotrebne dele.
const express = require("express");
const pool = require("../db");
const { authenticateToken, authorizeRoles } = require("../middleware/auth");

const router = express.Router();

router.get(
  "/:id/sub-path",
  authenticateToken,
  authorizeRoles("CUSTOMER", "TECHNICIAN", "ADMIN"),
  async (req, res) => {
    const requestId = req.params.id;
    const { fieldName } = req.body; // pri GET uporabi req.query

    if (!fieldName) {
      return res.status(400).json({
        message: "Polje je obvezno.",
      });
    }

    try {
      let query = `
        SELECT id, status, customer_id, technician_id
        FROM service_requests
        WHERE id = $1
      `;
      const values = [requestId];

      // Omejitev dostopa glede na vlogo.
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
        resource: result.rows[0],
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        message: "Napaka pri ... (opis operacije).",
      });
    }
  },
);

module.exports = router;
