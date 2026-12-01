// Predloga za stran/komponento, ki naloži podatke z backenda. Preimenuj nadomestna imena
// (ImeKomponente, ime-komponente, api-path, items, name, besedila "...") glede na nalogo.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/ImeKomponente.css";
import { API_URL } from "../config";

function ImeKomponente() {
  const navigate = useNavigate();

  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchItems = async () => {
      try {
        const token = localStorage.getItem("token");

        if (!token) {
          navigate("/login");
          return;
        }

        const response = await fetch(`${API_URL}/api/api-path`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await response.json();

        if (!response.ok) {
          setError(data.message || "Napaka pri pridobivanju podatkov.");
          return;
        }

        setItems(data.items);
      } catch (error) {
        console.error(error);
        setError("Napaka pri povezavi s strežnikom.");
      } finally {
        setLoading(false);
      }
    };

    fetchItems();
  }, [navigate]);

  if (loading) {
    return <p>Nalaganje...</p>;
  }

  if (error) {
    return <p className="ime-komponente-error">{error}</p>;
  }

  return (
    <div className="ime-komponente-page">
      <h2>Naslov strani</h2>

      {items.length === 0 ? (
        <p className="empty-message">Ni podatkov za prikaz.</p>
      ) : (
        <ul>
          {items.map((item) => (
            <li key={item.id}>{item.name}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default ImeKomponente;
