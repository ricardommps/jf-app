export const GARMIN_RETURN_URI = "jfapp:///garmin";

export class GarminConnectionError extends Error {
  constructor(public readonly code: string) {
    super(garminErrorMessage(code));
    this.name = "GarminConnectionError";
  }
}

export function garminErrorMessage(code?: string): string {
  switch (code) {
    case "access_denied":
      return "A autorização foi recusada. Você pode tentar novamente quando quiser.";
    case "GARMIN_ACCOUNT_ALREADY_LINKED":
      return "Esta conta Garmin já possui um vínculo. Desconecte o vínculo anterior antes de tentar novamente.";
    case "GARMIN_AUTHORIZATION_SUPERSEDED":
      return "Esta tentativa não está mais válida. Inicie uma nova conexão.";
    case "unavailable":
      return "A conexão Garmin está indisponível no momento. Tente novamente mais tarde.";
    case "session_changed":
      return "Entre novamente na sua conta Foltz para continuar.";
    case "unsupported_client":
      return "Para conectar sua conta Garmin, use o aplicativo Foltz instalado no celular.";
    case "invalid_response":
    case "invalid_return":
      return "Não foi possível confirmar o retorno da Garmin. Consulte o status ou tente conectar novamente.";
    default:
      return "Não foi possível concluir a conexão com a Garmin. Verifique sua internet e tente novamente.";
  }
}

export function validateGarminAuthorizationUrl(value: string): string {
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.hostname !== "connect.garmin.com" ||
      url.port ||
      url.username ||
      url.password ||
      url.pathname !== "/oauth2Confirm" ||
      url.searchParams.get("response_type") !== "code" ||
      url.searchParams.get("code_challenge_method") !== "S256" ||
      !/^[A-Za-z0-9_-]{43}$/.test(url.searchParams.get("state") ?? "") ||
      !/^[A-Za-z0-9_-]{43}$/.test(
        url.searchParams.get("code_challenge") ?? "",
      ) ||
      url.searchParams.has("client_secret")
    )
      throw new Error();
    return value;
  } catch {
    throw new GarminConnectionError("invalid_response");
  }
}

export function parseGarminReturn(value: string) {
  try {
    const url = new URL(value);
    const target = url.hostname
      ? `${url.hostname}${url.pathname}`.replace(/\/$/, "")
      : url.pathname.replace(/^\/+|\/+$/g, "");
    if (
      url.protocol !== "jfapp:" ||
      target !== "garmin" ||
      url.username ||
      url.password ||
      url.searchParams.get("provider") !== "garmin"
    )
      throw new Error();
    // A signal to query the API, never proof that an account is connected.
    return {
      connected: url.searchParams.get("connected") === "true",
      reason: url.searchParams.get("reason"),
    };
  } catch {
    throw new GarminConnectionError("invalid_return");
  }
}

// OAuth URLs and Garmin request context must not be captured by monitoring.
export function isGarminSensitiveUrl(value: unknown): boolean {
  return (
    typeof value === "string" &&
    (/^(?:\/?garmin(?:[/?]|$)|jfapp:\/\/dataUrl=)/i.test(value) ||
      /(?:\/api\/v2\/garmin(?:[/?]|$)|(?:https?:\/\/)?(?:[a-z0-9-]+\.)*garmin\.com(?:[/:?]|$)|jfapp:\/+(?:garmin)(?:[/?]|$))/i.test(
        value,
      ))
  );
}
