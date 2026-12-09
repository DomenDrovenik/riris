// Odjemalec za ServisDesk REST API. Prijavi se z računom agenta (POST /api/auth/login),
// JWT hrani v pomnilniku in se ob poteku (401) enkrat samodejno ponovno prijavi.

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const decodeTokenPayload = (token) => {
  try {
    const payload = token.split(".")[1];
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return {};
  }
};

export const createApiClient = ({ apiUrl, email, password, fetchImpl = fetch }) => {
  let token = null;
  let user = null;

  const send = async (method, path, body, authToken) => {
    let response;

    try {
      response = await fetchImpl(`${apiUrl}${path}`, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(
        0,
        `Backend ni dosegljiv na ${apiUrl}. Ali teče (npr. docker compose up)?`,
      );
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new ApiError(
        response.status,
        data.message || `Zahteva ${method} ${path} ni uspela.`,
      );
    }

    return data;
  };

  const login = async () => {
    if (!email || !password) {
      throw new ApiError(
        0,
        "Poverilnice niso nastavljene: nastavi SERVISDESK_EMAIL in SERVISDESK_PASSWORD (glej mcp-server/README.md).",
      );
    }

    const data = await send("POST", "/api/auth/login", { email, password });
    token = data.token;
    user = decodeTokenPayload(token);
    return user;
  };

  const request = async (method, path, body) => {
    if (!token) {
      await login();
    }

    try {
      return await send(method, path, body, token);
    } catch (error) {
      // Žeton velja 1 uro – ob 401 se enkrat ponovno prijavimo in poskusimo znova.
      if (error instanceof ApiError && error.status === 401) {
        await login();
        return send(method, path, body, token);
      }

      throw error;
    }
  };

  return {
    get: (path) => request("GET", path),
    patch: (path, body) => request("PATCH", path, body),
    currentUser: async () => {
      if (!token) {
        await login();
      }

      return user;
    },
  };
};
