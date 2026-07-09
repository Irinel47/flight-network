import NetworkChart from "./NetworkChart";
import data from "./network-data.json";

function App() {
  return (
    <div
      style={{
        minHeight: "100vh",
        color: "#3a2a1a",
        fontFamily: "Georgia, serif",
        padding: "40px clamp(16px, 5vw, 60px)",
        textAlign: "center",
      }}
    >
      <h1
        style={{ fontWeight: 400, letterSpacing: "0.02em", margin: "0 0 8px" }}
      >
        Flight <span style={{ color: "#5c2a12" }}>Network</span>
      </h1>
      <p style={{ color: "#7a5c3a", margin: "0 0 24px", fontStyle: "italic" }}>
        Top 1000 airports · {data.links.length.toLocaleString()} routes traced
        across the world.
      </p>
      <div style={{ maxWidth: 900, margin: "0 auto" }}>
        <NetworkChart data={data} />
      </div>
    </div>
  );
}

export default App;
