type Kind = "test" | "smtp" | "ses" | "mailgun" | "postmark" | "sendgrid" | "sparkpost" | "mailjet";

const marks: Record<Kind, { bg: string; fg: string; path: string }> = {
  test: { bg: "#d8f6f0", fg: "#007f83", path: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm-1.1 12.4-3.1-3.1 1.4-1.4 1.7 1.7 4-4 1.4 1.4z" },
  smtp: { bg: "#e7eeec", fg: "#10283f", path: "M4 7h16v10H4zm2 2 6 4 6-4" },
  ses: { bg: "#fff1e0", fg: "#c45500", path: "M5 15c0-3 2.2-5 5-5 .6-2.4 2.6-4 5-4 3 0 5.4 2.3 5.7 5.2C22.2 11.6 23 13 23 14.6 23 16.5 21.4 18 19.5 18H8.2C6.4 18 5 16.6 5 15z" },
  mailgun: { bg: "#fde8e8", fg: "#c23b3b", path: "M12 4 5 8v8l7 4 7-4V8zm0 3.2 4.2 2.4v4.8L12 16.8 7.8 14.4V9.6z" },
  postmark: { bg: "#fff6d8", fg: "#b8860b", path: "M5 6h14v12H5zm2 2v1.2L12 13l5-3.8V8z" },
  sendgrid: { bg: "#e4f0fb", fg: "#1a82e2", path: "M6 6h5v5H6zm7 0h5v5h-5zM6 13h5v5H6zm7 0h5v5h-5z" },
  sparkpost: { bg: "#fff0e4", fg: "#e85d04", path: "M12 3 9.5 9H4l4.5 3.6L6.8 19 12 15.4 17.2 19l-1.7-6.4L20 9h-5.5z" },
  mailjet: { bg: "#efe8fb", fg: "#6d3fc0", path: "M4 13c4-1 6-5 8-9 2 4 4 8 8 9-4 1-6 5-8 9-2-4-4-8-8-9z" },
};

export function ProviderMark({ kind, size = 36 }: { kind: string; size?: number }) {
  const mark = marks[(kind in marks ? kind : "smtp") as Kind];
  return <span className="provider-mark" style={{ width: size, height: size, background: mark.bg, color: mark.fg }} aria-hidden="true">
    <svg viewBox="0 0 24 24" width={size * 0.58} height={size * 0.58} fill="currentColor"><path d={mark.path} /></svg>
  </span>;
}
