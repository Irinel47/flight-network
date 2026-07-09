import { useEffect, useRef, useState, useMemo } from "react";
import * as d3 from "d3";
import * as topojson from "topojson-client";
import worldData from "./world-110m.json";

const WIDTH = 900;
const HEIGHT = 580;
const HOVER_RADIUS = 10;
const MARGIN = 30;

const PARCHMENT = "#f0e4c8";
const INK = "#3a2a1a";
const INK_LIGHT = "rgba(58, 42, 26, 0.35)";
const LAND = "#e6d3a3";
const ROUTE = "rgba(150, 60, 30, 0.08)";
const ROUTE_HIGHLIGHT = "rgba(58, 125, 68, 0.55)";
const DOT = "#5c2a12";
const DOT_HIGHLIGHT = "#3a7d44";
const DIMMED_DOT = "rgba(92, 42, 18, 0.15)";

const DOODLE_URLS = {
  whale:
    "https://static.vecteezy.com/system/resources/thumbnails/049/107/855/small_2x/humpback-whale-breaching-in-clear-ocean-waters-png.png",
  skull:
    "https://static.vecteezy.com/system/resources/thumbnails/021/381/376/small_2x/watercolor-hand-drawn-realistic-human-skull-png.png",
  serpent:
    "https://static.vecteezy.com/system/resources/thumbnails/060/159/129/small/nostalgic-breathtaking-jormungandr-midgard-serpent-norse-mythology-no-background-with-transparent-background-8k-free-png.png",
  kraken:
    "https://static.vecteezy.com/system/resources/thumbnails/027/246/734/small_2x/octopus-isolated-on-transparent-background-ai-generated-png.png",
};

const DOODLE_SIZE = 50; // px on screen at zoom 1
const DOODLE_MIN_SPACING = 70;
const DOODLE_COUNT = 6;

function throttle(fn, wait) {
  let last = 0;
  let timeout = null;
  return (...args) => {
    const now = Date.now();
    const remaining = wait - (now - last);
    if (remaining <= 0) {
      last = now;
      fn(...args);
    } else {
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        last = Date.now();
        fn(...args);
      }, remaining);
    }
  };
}

function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawBorder(ctx) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(MARGIN, MARGIN, WIDTH - 2 * MARGIN, HEIGHT - 2 * MARGIN);
  ctx.lineWidth = 0.8;
  ctx.strokeRect(
    MARGIN + 6,
    MARGIN + 6,
    WIDTH - 2 * MARGIN - 12,
    HEIGHT - 2 * MARGIN - 12,
  );
  ctx.lineWidth = 0.8;
  const step = 20;
  ctx.beginPath();
  for (let x = MARGIN; x <= WIDTH - MARGIN; x += step) {
    ctx.moveTo(x, MARGIN);
    ctx.lineTo(x, MARGIN - 4);
    ctx.moveTo(x, HEIGHT - MARGIN);
    ctx.lineTo(x, HEIGHT - MARGIN + 4);
  }
  for (let y = MARGIN; y <= HEIGHT - MARGIN; y += step) {
    ctx.moveTo(MARGIN, y);
    ctx.lineTo(MARGIN - 4, y);
    ctx.moveTo(WIDTH - MARGIN, y);
    ctx.lineTo(WIDTH - MARGIN + 4, y);
  }
  ctx.stroke();
}

function drawCompass(ctx, cx, cy, r) {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
  ctx.stroke();
  const drawPoint = (angle, length, letter) => {
    const tipX = cx + Math.sin(angle) * length;
    const tipY = cy - Math.cos(angle) * length;
    const baseX1 = cx + Math.sin(angle + Math.PI / 2) * (r * 0.15);
    const baseY1 = cy - Math.cos(angle + Math.PI / 2) * (r * 0.15);
    const baseX2 = cx + Math.sin(angle - Math.PI / 2) * (r * 0.15);
    const baseY2 = cy - Math.cos(angle - Math.PI / 2) * (r * 0.15);
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(baseX1, baseY1);
    ctx.lineTo(baseX2, baseY2);
    ctx.closePath();
    ctx.fill();
    if (letter) {
      ctx.save();
      ctx.font = "bold 11px 'Georgia', serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const lx = cx + Math.sin(angle) * (r + 10);
      const ly = cy - Math.cos(angle) * (r + 10);
      ctx.fillText(letter, lx, ly);
      ctx.restore();
    }
  };
  drawPoint(0, r, "N");
  drawPoint(Math.PI / 2, r * 0.8, "E");
  drawPoint(Math.PI, r * 0.8, "S");
  drawPoint(-Math.PI / 2, r * 0.8, "W");
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.sin(a) * r * 0.65, cy - Math.cos(a) * r * 0.65);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawScale(ctx, x, y) {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 1;
  const totalLen = 120;
  const segLen = totalLen / 4;
  for (let i = 0; i < 4; i++) {
    const sx = x + i * segLen;
    ctx.beginPath();
    ctx.rect(sx, y, segLen, 5);
    if (i % 2 === 0) ctx.fill();
    else ctx.stroke();
  }
  ctx.strokeRect(x, y, totalLen, 5);
  ctx.font = "9px 'Georgia', serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText("0", x, y + 8);
  ctx.fillText("2000", x + totalLen / 2, y + 8);
  ctx.fillText("4000 km", x + totalLen, y + 8);
  ctx.restore();
}

export default function NetworkChart({ data }) {
  const canvasRef = useRef(null);
  const quadtreeRef = useRef(null);
  const transformRef = useRef(d3.zoomIdentity);
  const zoomRef = useRef(null);
  const [hovered, setHovered] = useState(null);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState("");
  const [images, setImages] = useState(null);
  const [, forceRerender] = useState(0);

  const { nodes, links, countries, neighborsById } = useMemo(() => {
    const countries = topojson.feature(worldData, worldData.objects.countries);
    const projection = d3
      .geoNaturalEarth1()
      .fitSize([WIDTH - 2 * MARGIN - 20, HEIGHT - 2 * MARGIN - 20], countries);
    projection.translate([WIDTH / 2, HEIGHT / 2]);

    const nodes = data.nodes
      .map((d) => {
        const p = projection([d.lon, d.lat]);
        if (!p) return null;
        return { ...d, x: p[0], y: p[1] };
      })
      .filter(Boolean);

    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const links = data.links
      .map((l) => {
        const s = nodeById.get(l.source);
        const t = nodeById.get(l.target);
        if (!s || !t) return null;
        return { source: s, target: t };
      })
      .filter(Boolean);

    const neighborsById = new Map();
    for (const n of nodes) neighborsById.set(n.id, new Set());
    for (const l of links) {
      neighborsById.get(l.source.id).add(l.target.id);
      neighborsById.get(l.target.id).add(l.source.id);
    }

    return { nodes, links, countries, neighborsById };
  }, [data]);

  // Land mask + doodle placement
  const { landMaskCanvas, doodles } = useMemo(() => {
    // 1. Build a small offscreen canvas that says black=land, transparent=ocean
    const maskCanvas = document.createElement("canvas");
    maskCanvas.width = WIDTH;
    maskCanvas.height = HEIGHT;
    const mctx = maskCanvas.getContext("2d");
    const projection = d3
      .geoNaturalEarth1()
      .fitSize([WIDTH - 2 * MARGIN - 20, HEIGHT - 2 * MARGIN - 20], countries);
    projection.translate([WIDTH / 2, HEIGHT / 2]);
    const path = d3.geoPath(projection, mctx);
    mctx.fillStyle = "#000";
    mctx.beginPath();
    path({ type: "FeatureCollection", features: countries.features });
    mctx.fill();
    const maskData = mctx.getImageData(0, 0, WIDTH, HEIGHT).data;

    const isLand = (x, y) => {
      const xi = Math.round(x);
      const yi = Math.round(y);
      if (xi < 0 || yi < 0 || xi >= WIDTH || yi >= HEIGHT) return true;
      return maskData[(yi * WIDTH + xi) * 4 + 3] > 128; // alpha
    };

    const isOceanArea = (x, y, r) => {
      // sample the doodle's bounding box for any land pixel
      for (let dy = -r; dy <= r; dy += 4) {
        for (let dx = -r; dx <= r; dx += 4) {
          if (isLand(x + dx, y + dy)) return false;
        }
      }
      return true;
    };

    // 2. Place N doodles in ocean, well-spaced, inside the border
    const projectionForPlacement = d3
      .geoNaturalEarth1()
      .fitSize([WIDTH - 2 * MARGIN - 20, HEIGHT - 2 * MARGIN - 20], countries);
    projectionForPlacement.translate([WIDTH / 2, HEIGHT / 2]);

    const HAND_PLACED = [
      { kind: "whale", lon: -40, lat: 30 },
      { kind: "serpent", lon: -140, lat: 15 },
      { kind: "skull", lon: -130, lat: -40 },
      { kind: "kraken", lon: -15, lat: -30 },
      { kind: "whale", lon: 90, lat: -15 },
      { kind: "serpent", lon: 70, lat: -40 },
      { kind: "kraken", lon: 150, lat: -55 },
    ];

    const placed = HAND_PLACED.map((d) => {
      const p = projectionForPlacement([d.lon, d.lat]);
      return p ? { x: p[0], y: p[1], kind: d.kind } : null;
    }).filter(Boolean);

    return { landMaskCanvas: maskCanvas, doodles: placed };
  }, [countries]);

  // Preload doodle images
  useEffect(() => {
    let cancelled = false;
    Promise.all(
      Object.entries(DOODLE_URLS).map(async ([k, url]) => [
        k,
        await loadImage(url),
      ]),
    ).then((entries) => {
      if (cancelled) return;
      setImages(Object.fromEntries(entries));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Search suggestions
  const suggestions = useMemo(() => {
    if (!search.trim()) return [];
    const q = search.toLowerCase();
    return nodes
      .filter(
        (n) =>
          n.id.toLowerCase().includes(q) ||
          n.city?.toLowerCase().includes(q) ||
          n.name?.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [search, nodes]);

  // Zoom setup
  useEffect(() => {
    const canvas = canvasRef.current;
    const zoom = d3
      .zoom()
      .scaleExtent([1, 8])
      .on("zoom", (event) => {
        transformRef.current = event.transform;
        forceRerender((n) => n + 1);
      });
    zoomRef.current = zoom;
    d3.select(canvas).call(zoom).on("dblclick.zoom", null);
    return () => d3.select(canvas).on(".zoom", null);
  }, []);

  const resetZoom = () => {
    d3.select(canvasRef.current)
      .transition()
      .duration(500)
      .call(zoomRef.current.transform, d3.zoomIdentity);
  };

  // Draw
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    canvas.width = WIDTH * dpr;
    canvas.height = HEIGHT * dpr;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);

    ctx.fillStyle = PARCHMENT;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const grad = ctx.createRadialGradient(
      WIDTH / 2,
      HEIGHT / 2,
      WIDTH * 0.3,
      WIDTH / 2,
      HEIGHT / 2,
      WIDTH * 0.7,
    );
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, "rgba(90, 60, 30, 0.15)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    for (let i = 0; i < 4000; i++) {
      ctx.fillStyle = `rgba(90, 60, 30, ${Math.random() * 0.05})`;
      ctx.fillRect(Math.random() * WIDTH, Math.random() * HEIGHT, 1, 1);
    }

    const t = transformRef.current;
    ctx.save();
    ctx.beginPath();
    ctx.rect(
      MARGIN + 6,
      MARGIN + 6,
      WIDTH - 2 * MARGIN - 12,
      HEIGHT - 2 * MARGIN - 12,
    );
    ctx.clip();
    ctx.translate(t.x, t.y);
    ctx.scale(t.k, t.k);

    const projection = d3
      .geoNaturalEarth1()
      .fitSize([WIDTH - 2 * MARGIN - 20, HEIGHT - 2 * MARGIN - 20], countries);
    projection.translate([WIDTH / 2, HEIGHT / 2]);
    const ctxPath = d3.geoPath(projection, ctx);

    const graticule = d3.geoGraticule().step([20, 20])();
    ctx.strokeStyle = INK_LIGHT;
    ctx.lineWidth = 0.4 / t.k;
    ctx.setLineDash([2 / t.k, 3 / t.k]);
    ctx.beginPath();
    ctxPath(graticule);
    ctx.stroke();
    ctx.setLineDash([]);

    for (const feature of countries.features) {
      ctx.fillStyle = LAND;
      ctx.beginPath();
      ctxPath(feature);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.6 / t.k;
      ctx.beginPath();
      ctxPath(feature);
      ctx.stroke();
    }

    // Doodle images (if loaded)
    if (images) {
      const size = DOODLE_SIZE / t.k;
      ctx.globalAlpha = 0.75;
      for (const d of doodles) {
        const img = images[d.kind];
        if (!img) continue;
        ctx.drawImage(img, d.x - size / 2, d.y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
    }

    // Ocean labels
    ctx.save();
    ctx.fillStyle = "rgba(58, 42, 26, 0.85)";
    ctx.font = `italic ${11 / t.k}px 'Georgia', serif`;
    ctx.textAlign = "center";
    const oceanLabels = [
      { name: "PACIFIC  OCEAN", lon: -150, lat: 0 },
      { name: "ATLANTIC  OCEAN", lon: -30, lat: 5 },
      { name: "INDIAN  OCEAN", lon: 75, lat: -25 },
      { name: "ARCTIC  OCEAN", lon: 0, lat: 78 },
      { name: "SOUTHERN  OCEAN", lon: 30, lat: -60 },
    ];
    for (const o of oceanLabels) {
      const p = projection([o.lon, o.lat]);
      if (p) ctx.fillText(o.name, p[0], p[1]);
    }
    ctx.restore();

    // Routes
    if (selected) {
      ctx.strokeStyle = "rgba(150, 60, 30, 0.03)";
      ctx.lineWidth = 0.4 / t.k;
      ctx.beginPath();
      for (const l of links) {
        if (l.source.id !== selected && l.target.id !== selected) {
          ctx.moveTo(l.source.x, l.source.y);
          ctx.lineTo(l.target.x, l.target.y);
        }
      }
      ctx.stroke();
      ctx.strokeStyle = ROUTE_HIGHLIGHT;
      ctx.lineWidth = 1 / t.k;
      ctx.beginPath();
      for (const l of links) {
        if (l.source.id === selected || l.target.id === selected) {
          ctx.moveTo(l.source.x, l.source.y);
          ctx.lineTo(l.target.x, l.target.y);
        }
      }
      ctx.stroke();
    } else {
      ctx.strokeStyle = ROUTE;
      ctx.lineWidth = 0.5 / t.k;
      ctx.beginPath();
      for (const l of links) {
        ctx.moveTo(l.source.x, l.source.y);
        ctx.lineTo(l.target.x, l.target.y);
      }
      ctx.stroke();
    }

    // Dots
    const dotR = 1.6 / t.k;
    if (selected) {
      const neighbors = neighborsById.get(selected) || new Set();
      ctx.fillStyle = DIMMED_DOT;
      for (const n of nodes) {
        if (n.id === selected || neighbors.has(n.id)) continue;
        ctx.beginPath();
        ctx.arc(n.x, n.y, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = DOT;
      for (const n of nodes) {
        if (neighbors.has(n.id)) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, 2.2 / t.k, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const sel = nodes.find((n) => n.id === selected);
      if (sel) {
        ctx.fillStyle = DOT_HIGHLIGHT;
        ctx.beginPath();
        ctx.arc(sel.x, sel.y, 5 / t.k, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2 / t.k;
        ctx.beginPath();
        ctx.arc(sel.x, sel.y, 5 / t.k, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = DOT;
      for (const n of nodes) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();

    drawBorder(ctx);
    drawCompass(ctx, MARGIN + 55, HEIGHT - MARGIN - 55, 22);
    drawScale(ctx, WIDTH - MARGIN - 180, HEIGHT - MARGIN - 25);

    quadtreeRef.current = d3
      .quadtree()
      .x((d) => d.x)
      .y((d) => d.y)
      .addAll(nodes);
  });

  const handleMove = throttle((e) => {
    const canvas = canvasRef.current;
    const qt = quadtreeRef.current;
    if (!canvas || !qt) return;
    const rect = canvas.getBoundingClientRect();
    const screenX = e.clientX - rect.left;
    const screenY = e.clientY - rect.top;
    const t = transformRef.current;
    const worldX = (screenX - t.x) / t.k;
    const worldY = (screenY - t.y) / t.k;
    const nearest = qt.find(worldX, worldY, HOVER_RADIUS / t.k);
    setHovered(nearest ? { node: nearest, x: screenX, y: screenY } : null);
  }, 30);

  const handleClick = (e) => {
    if (e.defaultPrevented) return;
    const canvas = canvasRef.current;
    const qt = quadtreeRef.current;
    if (!canvas || !qt) return;
    const rect = canvas.getBoundingClientRect();
    const screenX = e.clientX - rect.left;
    const screenY = e.clientY - rect.top;
    const t = transformRef.current;
    const worldX = (screenX - t.x) / t.k;
    const worldY = (screenY - t.y) / t.k;
    const nearest = qt.find(worldX, worldY, HOVER_RADIUS / t.k);
    if (nearest) {
      setSelected((prev) => (prev === nearest.id ? null : nearest.id));
    } else {
      setSelected(null);
    }
  };

  const pickAirport = (node) => {
    setSelected(node.id);
    setSearch("");
  };

  return (
    <div style={{ width: WIDTH, margin: "0 auto" }}>
      {/* Search — above the map */}
      <div
        style={{
          marginBottom: 12,
          fontFamily: "Georgia, serif",
          position: "relative",
          display: "inline-block",
        }}
      >
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="🔍 Search airport..."
          style={{
            padding: "6px 10px",
            border: "1.5px solid #3a2a1a",
            borderRadius: 3,
            background: "#faf1d9",
            color: "#3a2a1a",
            fontFamily: "Georgia, serif",
            fontSize: 12,
            width: 240,
            outline: "none",
            boxShadow: "2px 2px 0 rgba(58, 42, 26, 0.2)",
          }}
        />
        {suggestions.length > 0 && (
          <div
            style={{
              position: "absolute",
              top: "100%",
              left: 0,
              marginTop: 4,
              background: "#faf1d9",
              border: "1.5px solid #3a2a1a",
              borderRadius: 3,
              boxShadow: "2px 2px 0 rgba(58, 42, 26, 0.2)",
              minWidth: 260,
              zIndex: 10,
            }}
          >
            {suggestions.map((n) => (
              <div
                key={n.id}
                onClick={() => pickAirport(n)}
                style={{
                  padding: "5px 10px",
                  cursor: "pointer",
                  fontSize: 12,
                  color: "#3a2a1a",
                  borderBottom: "1px solid rgba(58, 42, 26, 0.15)",
                }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.background = "#f0e4c8")
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.background = "transparent")
                }
              >
                <span style={{ color: "#5c2a12", fontWeight: 700 }}>
                  {n.id}
                </span>
                {" — "}
                {n.city}, {n.country}
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{ position: "relative", width: WIDTH, height: HEIGHT }}>
        <canvas
          ref={canvasRef}
          onMouseMove={handleMove}
          onMouseLeave={() => setHovered(null)}
          onClick={handleClick}
          onDoubleClick={resetZoom}
          style={{
            width: WIDTH,
            height: HEIGHT,
            display: "block",
            cursor: "grab",
            boxShadow: "0 4px 20px rgba(58, 42, 26, 0.25)",
          }}
        />
        {hovered && (
          <div
            style={{
              position: "absolute",
              left: hovered.x + 12,
              top: hovered.y + 12,
              background: "#faf1d9",
              border: "1.5px solid #3a2a1a",
              borderRadius: 3,
              padding: "8px 12px",
              fontSize: 12,
              fontFamily: "Georgia, serif",
              color: "#3a2a1a",
              pointerEvents: "none",
              whiteSpace: "nowrap",
              boxShadow: "3px 3px 0 rgba(58, 42, 26, 0.2)",
            }}
          >
            <div
              style={{
                color: "#5c2a12",
                fontWeight: 700,
                fontSize: 14,
                fontStyle: "italic",
              }}
            >
              {hovered.node.id}
            </div>
            <div style={{ marginTop: 2 }}>{hovered.node.name}</div>
            <div style={{ color: "#7a5c3a" }}>
              {hovered.node.city}, {hovered.node.country}
            </div>
            <div
              style={{ color: "#7a5c3a", marginTop: 4, fontStyle: "italic" }}
            >
              ✦ {hovered.node.connections} routes
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
