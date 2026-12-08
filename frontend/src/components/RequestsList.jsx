import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/CustomerRequests.css";
import { API_URL } from "../config";

// Usklajeno z enumom request_status v db/init.sql in allowedStatuses v backendu.
const statusOptions = ["NEW", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"];

function RequestsList({ role }) {
  const navigate = useNavigate();

  const [requests, setRequests] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  // "" pomeni »Vsi statusi« (brez filtra).
  const [statusFilter, setStatusFilter] = useState("");

  useEffect(() => {
    // Ob hitri menjavi filtra prezre odgovor prejšnjega (zastarelega) klica.
    let ignore = false;

    const fetchRequests = async () => {
      try {
        const token = localStorage.getItem("token");
        const query = statusFilter
          ? `?status=${encodeURIComponent(statusFilter)}`
          : "";
        const response = await fetch(`${API_URL}/api/requests${query}`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await response.json();

        if (ignore) {
          return;
        }

        if (!response.ok) {
          setError(data.message || "Napaka pri pridobivanju zahtevkov.");
          return;
        }

        setRequests(data.requests);
      } catch (error) {
        if (ignore) {
          return;
        }

        console.error(error);
        setError("Napaka pri povezavi s strežnikom.");
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    };

    fetchRequests();

    return () => {
      ignore = true;
    };
  }, [statusFilter]);

  const handleStatusFilterChange = (event) => {
    setStatusFilter(event.target.value);
    setLoading(true);
    setError("");
  };

  let title = "";

  if (role === "CUSTOMER") {
    title = "Moji zahtevki";
  } else if (role === "TECHNICIAN") {
    title = "Dodeljeni zahtevki";
  } else if (role === "ADMIN") {
    title = "Vsi zahtevki";
  }

  return (
    <div className="requests-page">
      <div className="requests-header">
        <h2>{title}</h2>

        {role === "CUSTOMER" && (
          <button
            className="new-request-button"
            onClick={() => navigate("/new-request")}
          >
            + Nov zahtevek
          </button>
        )}

        {role === "ADMIN" && (
          <div className="status-filter">
            <label htmlFor="status-filter">Status</label>
            <select
              id="status-filter"
              value={statusFilter}
              onChange={handleStatusFilterChange}
            >
              <option value="">Vsi statusi</option>
              {statusOptions.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Glava ostane vidna med nalaganjem in ob napaki (filter mora biti vedno na voljo). */}
      {loading && <p>Nalaganje zahtevkov...</p>}

      {!loading && error && <p className="requests-error">{error}</p>}

      {!loading && !error && (requests.length === 0 ? (
        <p className="empty-message">
          {statusFilter
            ? `Ni zahtevkov s statusom ${statusFilter}.`
            : "Ni servisnih zahtevkov za prikaz."}
        </p>
      ) : (
        <div className="requests-list">
          {requests.map((request) => (
            <div className="request-row" key={request.id}>
              <div className="request-image">Slika</div>

              <div className="request-info">
                <h3>{request.title}</h3>

                <p className="request-device">
                  {request.appliance_type} | {request.brand} | {request.model}
                </p>

                <p className="request-description">{request.description}</p>
              </div>

              <div className="request-meta">
                <p className="request-status">{request.status}</p>

                <p className="request-date">
                  {new Date(request.created_at).toLocaleDateString("sl-SI")}
                </p>
              </div>

              <button
                className="details-button"
                onClick={() => navigate(`/requests/${request.id}`)}
              >
                &gt;
              </button>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export default RequestsList;
