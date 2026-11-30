import { redirect } from "next/navigation";

/**
 * Fallback redirect untuk rute /app agar tidak pernah menghasilkan 404
 * jika diakses langsung oleh pengguna atau PWA lama.
 */
export default function AppIndexPage() {
  redirect("/app/dashboard");
}
