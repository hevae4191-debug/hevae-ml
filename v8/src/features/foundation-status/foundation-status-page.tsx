type FoundationStatusPageProps = {
  environment: string;
};

export function FoundationStatusPage({
  environment,
}: FoundationStatusPageProps) {
  return (
    <main>
      <h1>HEVAE V8 — fondation technique</h1>
      <p>Phase 1A : socle applicatif en cours de préparation.</p>
      <p>Environnement : {environment}</p>
    </main>
  );
}
