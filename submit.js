const { getSession } = require("../lib/session");

// Felder müssen zu den Formularen in index.html passen.
const TYPES = {
  endban: {
    title: "Endban-Antrag",
    color: 0xe11d48,
    fields: [
      { name: "robloxName", label: "Roblox-Name", max: 60, req: true },
      { name: "reason", label: "Grund des Banns", max: 200, req: false },
      { name: "appeal", label: "Warum soll der Bann aufgehoben werden?", max: 1500, req: true }
    ]
  },
  report: {
    title: "Spielreport",
    color: 0xf59e0b,
    fields: [
      { name: "reported", label: "Gemeldeter Spieler", max: 60, req: true },
      { name: "description", label: "Was ist passiert?", max: 1500, req: true },
      { name: "evidence", label: "Beweis-Link", max: 300, req: false, url: true }
    ]
  },
  bug: {
    title: "Bug-Meldung",
    color: 0x2563eb,
    fields: [
      { name: "title", label: "Titel", max: 120, req: true },
      {
        name: "area", label: "Bereich", req: true,
        options: ["Fahrzeuge", "HUD / Hub", "Handy", "Polizei", "Feuerwehr", "Rettungsdienst", "Sonstiges"]
      },
      { name: "steps", label: "Schritte", max: 1500, req: true },
      { name: "expected", label: "Was passiert stattdessen?", max: 800, req: true }
    ]
  },
  creator: {
    title: "Content-Creator-Bewerbung",
    color: 0x16a34a,
    fields: [
      { name: "platform", label: "Plattform", req: true, options: ["YouTube", "TikTok"] },
      { name: "profileUrl", label: "Kanal-/Profil-Link", max: 200, req: true, url: true },
      { name: "subscribers", label: "Abonnenten / Follower", req: true, number: true },
      { name: "videoUrl", label: "Video-Link", max: 200, req: true, url: true },
      { name: "views", label: "Aufrufe des Videos", req: true, number: true },
      { name: "note", label: "Anmerkung", max: 500, req: false }
    ]
  }
};

const CREATOR_RULES = {
  YouTube: { minSubs: 500, minViews: 600, hosts: ["youtube.com", "youtu.be"], subsLabel: "Abonnenten" },
  TikTok: { minSubs: 1000, minViews: 1000, hosts: ["tiktok.com"], subsLabel: "Follower" }
};

function hostOk(url, hosts) {
  const h = new URL(url).hostname.replace(/^www\./, "");
  return hosts.some(x => h === x || h.endsWith("." + x));
}

function trunc(v, n = 1024) {
  return v.length > n ? v.slice(0, n - 1) + "…" : v;
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "Methode nicht erlaubt." });

  const user = getSession(req);
  if (!user) return res.status(401).json({ error: "Bitte melde dich zuerst mit Discord an." });

  const body = req.body || {};
  const cfg = TYPES[body.type];
  if (!cfg) return res.status(400).json({ error: "Unbekannter Formulartyp." });

  const data = body.data && typeof body.data === "object" ? body.data : {};
  const values = {};

  for (const f of cfg.fields) {
    const v = String(data[f.name] ?? "").trim();
    if (f.req && !v) return res.status(400).json({ error: `Pflichtfeld fehlt: ${f.label}` });
    if (f.max && v.length > f.max) return res.status(400).json({ error: `${f.label}: maximal ${f.max} Zeichen.` });
    if (f.options && v && !f.options.includes(v)) return res.status(400).json({ error: `${f.label}: ungültige Auswahl.` });
    if (f.url && v) {
      try {
        if (new URL(v).protocol !== "https:") throw new Error("kein https");
      } catch (e) {
        return res.status(400).json({ error: `${f.label}: bitte einen gültigen https-Link angeben.` });
      }
    }
    if (f.number && v && !/^\d{1,9}$/.test(v)) {
      return res.status(400).json({ error: `${f.label}: bitte eine ganze Zahl eingeben.` });
    }
    values[f.name] = v;
  }

  if (body.type === "creator") {
    const rule = CREATOR_RULES[values.platform];
    if (!hostOk(values.profileUrl, rule.hosts)) {
      return res.status(400).json({ error: `Der Profil-Link passt nicht zu ${values.platform}.` });
    }
    if (!hostOk(values.videoUrl, rule.hosts)) {
      return res.status(400).json({ error: `Der Video-Link passt nicht zu ${values.platform}.` });
    }
    if (Number(values.subscribers) < rule.minSubs) {
      return res.status(400).json({ error: `Für ${values.platform} brauchst du mindestens ${rule.minSubs} ${rule.subsLabel}.` });
    }
    if (Number(values.views) < rule.minViews) {
      return res.status(400).json({ error: `Das Video braucht mindestens ${rule.minViews} Aufrufe.` });
    }
  }

  const webhook = process.env.REPORT_WEBHOOK_URL;
  if (!webhook) {
    return res.status(500).json({ error: "Server ist nicht eingerichtet (REPORT_WEBHOOK_URL fehlt)." });
  }

  const embed = {
    title: cfg.title,
    color: cfg.color,
    timestamp: new Date().toISOString(),
    fields: cfg.fields.map(f => ({
      name: f.label,
      value: trunc(values[f.name] || "–"),
      inline: false
    })),
    footer: { text: `Eingereicht von ${user.username} (${user.id})` }
  };

  const r = await fetch(webhook, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "Notruf Support",
      allowed_mentions: { parse: [] },
      embeds: [embed]
    })
  });
  if (!r.ok) {
    return res.status(502).json({ error: "Die Nachricht konnte nicht zugestellt werden. Bitte später erneut versuchen." });
  }

  res.json({ ok: true });
};
