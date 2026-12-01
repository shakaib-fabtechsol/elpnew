import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import ClientForm from "./ClientForm";

/** A client's own page: Add New Client's six steps as tabs, each saved on its own. */
export default function ClientPage() {
  const { id } = useParams();
  const [query] = useSearchParams();
  const navigate = useNavigate();
  return (
    <div className="space-y-4">
      <ClientForm key={id} clientId={Number(id)} initialStep={query.get("step")} onClose={() => navigate("/clients")} />
    </div>
  );
}
