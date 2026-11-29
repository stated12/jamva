/** Shows the result of an admin button (error from the database, or "Done"). Admin pages are English only. */
export default function AdminFlash({ err, ok }: { err?: string; ok?: string }) {
  if (err) return <p className="mb-4 rounded-xl bg-soft p-3 text-sm font-bold text-chilli">Could not save: {err}</p>;
  if (ok) return <p className="mb-4 rounded-xl bg-leaf-soft p-3 text-sm font-bold text-leaf">Done.</p>;
  return null;
}
