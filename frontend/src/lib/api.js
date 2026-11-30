import axios from "axios";

export const BACKEND = process.env.REACT_APP_BACKEND_URL;
export const api = axios.create({ baseURL: `${BACKEND}/api`, withCredentials: true });

export function errMsg(e) {
  const d = e?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => x?.msg).filter(Boolean).join(" ");
  return "Qualcosa è andato storto. Riprova.";
}

export const COLORS = {
  amber: { main: "#D97706", soft: "#FEF3C7", ink: "#92400E" },
  sky: { main: "#0284C7", soft: "#E0F2FE", ink: "#075985" },
  emerald: { main: "#059669", soft: "#D1FAE5", ink: "#065F46" },
  violet: { main: "#7C3AED", soft: "#EDE9FE", ink: "#5B21B6" },
  orange: { main: "#EA580C", soft: "#FFEDD5", ink: "#9A3412" },
  cyan: { main: "#0891B2", soft: "#CFFAFE", ink: "#155E75" },
  green: { main: "#16A34A", soft: "#DCFCE7", ink: "#166534" },
  rose: { main: "#E11D48", soft: "#FFE4E6", ink: "#9F1239" },
  indigo: { main: "#4F46E5", soft: "#E0E7FF", ink: "#3730A3" },
  slate: { main: "#475569", soft: "#E2E8F0", ink: "#1E293B" },
};

export const color = (k) => COLORS[k] || COLORS.indigo;
