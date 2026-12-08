import "../styles/RequestHistory.css";

const roleLabels = {
  CUSTOMER: "Stranka",
  TECHNICIAN: "Serviser",
  ADMIN: "Administrator",
};

// Prehod (ASSIGNED → IN_PROGRESS), samo nov status (ustvarjanje) ali nič (starejši vnos s komentarjem).
const formatStatus = (entry) => {
  if (entry.old_status && entry.new_status) {
    return `${entry.old_status} → ${entry.new_status}`;
  }

  return entry.new_status || "";
};

function RequestHistory({ history, loading, error }) {
  return (
    <div className="request-history">
      <HistoryContent history={history} loading={loading} error={error} />
    </div>
  );
}

function HistoryContent({ history, loading, error }) {
  if (loading) {
    return <p className="history-message">Nalaganje zgodovine...</p>;
  }

  if (error) {
    return <p className="history-error">{error}</p>;
  }

  if (history.length === 0) {
    return <p className="history-message">Ni zapisov v zgodovini.</p>;
  }

  return (
    <ol className="history-list">
      {history.map((entry) => {
        const status = formatStatus(entry);

        return (
          <li key={entry.id} className="history-item">
            <div className="history-meta">
              <span>{new Date(entry.created_at).toLocaleString("sl-SI")}</span>
              <span>
                {entry.user_first_name} {entry.user_last_name} (
                {roleLabels[entry.user_role] || entry.user_role})
              </span>
            </div>

            {status && <p className="history-status">{status}</p>}

            {entry.comment && (
              <p className="history-comment">{entry.comment}</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export default RequestHistory;
