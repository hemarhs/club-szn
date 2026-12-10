export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Loading"
      style={{ minHeight: "80svh", display: "grid", placeItems: "center", paddingTop: "var(--header-h)" }}
    >
      <span className="display display-m metal" style={{ fontStyle: "italic" }}>
        SZN.
      </span>
    </div>
  );
}
