export function revolutionSettings(env = process.env) {
  const isProduction = env.NODE_ENV === "production";
  const frontendUrl =
    env.REVOLUTION_FRONTEND_URL ||
    (isProduction
      ? "https://revolutionrumble.com.au"
      : "http://localhost:5173");
  const frontendOrigins = (
    env.REVOLUTION_FRONTEND_ORIGINS ||
    (isProduction
      ? "https://revolutionrumble.com.au,https://www.revolutionrumble.com.au"
      : "http://localhost:5173,http://127.0.0.1:5173")
  )
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (!isProduction) {
    for (const origin of ["http://localhost:5173", "http://127.0.0.1:5173"])
      if (!frontendOrigins.includes(origin)) frontendOrigins.push(origin);
  }
  for (const origin of [frontendUrl, ...frontendOrigins]) {
    const url = new URL(origin);
    if (
      url.origin !== origin ||
      !["http:", "https:"].includes(url.protocol) ||
      (isProduction && url.protocol !== "https:")
    ) {
      throw new Error(
        "Revolution frontend settings must be exact HTTP origins (HTTPS in production).",
      );
    }
  }
  if (!frontendOrigins.includes(frontendUrl))
    throw new Error(
      "REVOLUTION_FRONTEND_URL must be included in REVOLUTION_FRONTEND_ORIGINS.",
    );
  const sessionSameSite =
    env.REVOLUTION_SESSION_SAME_SITE || (isProduction ? "none" : "lax");
  if (
    !["none", "lax", "strict"].includes(sessionSameSite) ||
    (!isProduction && sessionSameSite === "none")
  )
    throw new Error("Invalid REVOLUTION_SESSION_SAME_SITE.");
  return {
    isProduction,
    frontendUrl,
    frontendOrigins,
    sessionSameSite,
    sessionSecret: env.REVOLUTION_SESSION_SECRET || env.SECRET_KEY,
  };
}

export function validateRevolutionEnvironment(env = process.env) {
  if (!env.MONGO_URI_REVOLUTION?.trim()) return;
  const settings = revolutionSettings(env);
  if (settings.isProduction) {
    if ((settings.sessionSecret || "").length < 32)
      throw new Error(
        "Revolution's session secret must be at least 32 characters in production.",
      );
    if (!(env.REVOLUTION_AUTH_FROM_EMAIL || env.REVOLUTION_FROM_EMAIL))
      throw new Error(
        "Configure REVOLUTION_AUTH_FROM_EMAIL or REVOLUTION_FROM_EMAIL.",
      );
    if (!(env.REVOLUTION_RESEND_API_KEY || env.REVOLUTION_EMAIL_HOST))
      throw new Error("Configure Revolution's Resend or SMTP delivery.");
  }
}
