const { setSession } = require("../lib/session");

// Tauscht den Discord-Code gegen ein Token und speichert den Login als signiertes Cookie.
module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "Methode nicht erlaubt." });

  const { code } = req.body || {};
  if (typeof code !== "string" || !code || code.length > 300) {
    return res.status(400).json({ error: "Ungültiger Login-Code. Bitte erneut anmelden." });
  }

  const clientId = process.env.DISCORD_CLIENT_ID || "1586403816167710722";
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  const redirectUri = process.env.DISCORD_REDIRECT_URI || "https://webseite-notruf-hambv2.vercel.app/";
  if (!clientSecret) {
    return res.status(500).json({ error: "Server ist nicht eingerichtet (DISCORD_CLIENT_SECRET fehlt)." });
  }

  const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri
    })
  });
  if (!tokenRes.ok) {
    return res.status(401).json({ error: "Discord-Anmeldung fehlgeschlagen. Bitte erneut versuchen." });
  }
  const token = await tokenRes.json();

  const userRes = await fetch("https://discord.com/api/users/@me", {
    headers: { Authorization: `Bearer ${token.access_token}` }
  });
  if (!userRes.ok) {
    return res.status(401).json({ error: "Discord-Profil konnte nicht geladen werden." });
  }
  const u = await userRes.json();

  setSession(res, {
    id: u.id,
    username: u.global_name || u.username,
    avatar: u.avatar || null
  });
  res.json({ ok: true });
};
