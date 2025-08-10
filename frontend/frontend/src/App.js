import React, { useEffect, useMemo, useRef, useState } from "react";

// --- Chart.js core & scales
import {
  Chart as ChartJS,
  TimeScale,
  LinearScale,
  CategoryScale,
  Tooltip,
  Legend,
  Filler,
  BarController,
  BarElement,
  LineController,
  LineElement,
} from "chart.js";

// --- Финансовые (свечи/ohlc)
import {
  CandlestickController,
  CandlestickElement,
  OhlcController,
  OhlcElement,
} from "chartjs-chart-financial";

// --- адаптер времени для оси X
import "chartjs-adapter-date-fns";

// обязательная регистрация всего, что используем
ChartJS.register(
  TimeScale,
  LinearScale,
  CategoryScale,
  Tooltip,
  Legend,
  Filler,
  BarController,
  BarElement,
  LineController,
  LineElement,
  CandlestickController,
  CandlestickElement,
  OhlcController,
  OhlcElement
);

// ---- небольшие стили прямо здесь, чтобы ничего больше не менять
const styles = {
  page: { fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif", padding: 20 },
  row: { display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 12 },
  select: { padding: "6px 10px", borderRadius: 8, border: "1px solid #ddd" },
  btn: {
    padding: "6px 12px",
    borderRadius: 8,
    border: "1px solid #ddd",
    background: "#fff",
    cursor: "pointer",
  },
  card: {
    background: "#fff",
    border: "1px solid #eee",
    borderRadius: 12,
    padding: 16,
    boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
  },
  table: { width: "100%", borderCollapse: "collapse" },
  thtd: { padding: "8px 10px", borderBottom: "1px solid #eee", textAlign: "left" },
  badge: {
    display: "inline-block",
    padding: "2px 8px",
    borderRadius: 999,
    fontSize: 12,
    background: "#eef6ff",
    color: "#2874f0",
  },
};

const INTERVALS = [
  { id: "1m", name: "1m" },
  { id: "5m", name: "5m" },
  { id: "15m", name: "15m" },
  { id: "1h", name: "1h" },
  { id: "4h", name: "4h" },
  { id: "1d", name: "1d" },
];

const TOP5 = ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"];

const formatUSD = (n) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact" }).format(
    Number(n || 0)
  );

export default function App() {
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [interval, setInterval] = useState("1h");
  const [chartMode, setChartMode] = useState("candles"); // 'candles' | 'line'
  const [loading, setLoading] = useState(false);
  const [top, setTop] = useState([]);
  const [error, setError] = useState("");

  const canvasRef = useRef(null);
  const chartRef = useRef(null);

  const title = useMemo(() => `${symbol} (${interval.toUpperCase()})`, [symbol, interval]);

  // ------- загрузка Klines c Binance
  async function loadKlines(sym = symbol, intv = interval, limit = 200) {
    const url = `https://api.binance.com/api/v3/klines?symbol=${sym}&interval=${intv}&limit=${limit}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Binance klines HTTP ${res.status}`);
    const raw = await res.json();
    // kline: [openTime, open, high, low, close, volume, closeTime, ...]
    const candles = raw.map((k) => ({
      x: k[0], // timestamp ms
      o: +k[1],
      h: +k[2],
      l: +k[3],
      c: +k[4],
      v: +k[5],
    }));
    return candles;
  }

  // ------- загрузка топ-5 по объёму
  async function loadTop5() {
    const param = encodeURIComponent(JSON.stringify(TOP5));
    const url = `https://api.binance.com/api/v3/ticker/24hr?symbols=${param}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Binance 24hr HTTP ${res.status}`);
    const arr = await res.json();
    const mapped = arr
      .map((t) => ({
        symbol: t.symbol,
        lastPrice: +t.lastPrice,
        priceChangePercent: +t.priceChangePercent,
        quoteVolume: +t.quoteVolume, // объём в $ quote asset
      }))
      .sort((a, b) => b.quoteVolume - a.quoteVolume);
    setTop(mapped);
  }

  // ------- построение/обновление графика
  async function build() {
    setError("");
    setLoading(true);
    try {
      const data = await loadKlines();
      const ctx = canvasRef.current.getContext("2d");

      // уничтожить предыдущий инстанс
      if (chartRef.current) {
        chartRef.current.destroy();
      }

      const candleDataset = {
        type: "candlestick",
        label: "Свечи",
        data: data.map((d) => ({ x: d.x, o: d.o, h: d.h, l: d.l, c: d.c })),
        yAxisID: "y",
        borderColor: "#00b894",
        color: {
          up: "#16a34a",
          down: "#ef4444",
          unchanged: "#94a3b8",
        },
      };

      const lineDataset = {
        type: "line",
        label: "Close",
        data: data.map((d) => ({ x: d.x, y: d.c })),
        yAxisID: "y",
        tension: 0.25,
        borderWidth: 2,
        pointRadius: 0,
        borderColor: "#0ea5e9",
        fill: false,
      };

      const volumeDataset = {
        type: "bar",
        label: "Объём",
        data: data.map((d) => ({ x: d.x, y: d.v })),
        yAxisID: "y1",
        backgroundColor: "rgba(148, 163, 184, 0.35)",
        borderWidth: 0,
        barPercentage: 1.0,
        categoryPercentage: 1.0,
      };

      const datasets =
        chartMode === "candles"
          ? [candleDataset, volumeDataset]
          : [lineDataset, volumeDataset];

      chartRef.current = new ChartJS(ctx, {
        data: { datasets },
        options: {
          parsing: false,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: "top" },
            tooltip: {
              mode: "index",
              intersect: false,
              callbacks: {
                // красивый тултип для свечей
                label: (ctx) => {
                  const dsType = ctx.dataset.type;
                  if (dsType === "candlestick") {
                    const v = ctx.raw;
                    return ` O:${v.o}  H:${v.h}  L:${v.l}  C:${v.c}`;
                  }
                  if (dsType === "bar") return ` Vol: ${Number(ctx.raw.y).toLocaleString()}`;
                  return ` Close: ${ctx.parsed.y}`;
                },
              },
            },
          },
          scales: {
            x: {
              type: "time",
              time: {
                tooltipFormat: "dd MMM HH:mm",
              },
              ticks: { maxRotation: 0, autoSkip: true },
              grid: { display: false },
            },
            y: {
              position: "left",
              ticks: {
                callback: (v) => `$${v}`,
              },
              grid: { color: "rgba(0,0,0,0.05)" },
            },
            y1: {
              position: "right",
              display: true,
              grid: { drawOnChartArea: false },
              ticks: {
                callback: (v) =>
                  new Intl.NumberFormat("en", { notation: "compact" }).format(v),
              },
            },
          },
          interaction: { mode: "index", intersect: false },
        },
      });
    } catch (e) {
      console.error(e);
      setError(e.message || String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    build();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, interval, chartMode]);

  useEffect(() => {
    loadTop5().catch(console.error);
  }, []);

  // зачистка при размонтировании
  useEffect(() => {
    return () => {
      if (chartRef.current) chartRef.current.destroy();
    };
  }, []);

  return (
    <div style={styles.page}>
      <h2 style={{ margin: 0 }}>
        Crypto Dashboard • <span style={styles.badge}>{symbol}</span>{" "}
        <small style={{ color: "#64748b" }}>Binance, real‑time</small>
      </h2>

      <div style={styles.row}>
        <label>Интервал:</label>
        <select
          style={styles.select}
          value={interval}
          onChange={(e) => setInterval(e.target.value)}
        >
          {INTERVALS.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>

        <label>Вид:</label>
        <select
          style={styles.select}
          value={chartMode}
          onChange={(e) => setChartMode(e.target.value)}
        >
          <option value="candles">Свечи + объём</option>
          <option value="line">Линия + объём</option>
        </select>

        <button className="btn" style={styles.btn} onClick={build} disabled={loading}>
          {loading ? "Загрузка…" : "Обновить"}
        </button>
      </div>

      {error ? (
        <div style={{ ...styles.card, color: "#b91c1c", borderColor: "#fecaca" }}>
          Ошибка: {error}
        </div>
      ) : null}

      <div style={{ ...styles.card, height: 420, marginBottom: 20 }}>
        <div style={{ marginBottom: 8, color: "#334155", fontWeight: 600 }}>{title}</div>
        <canvas ref={canvasRef} />
      </div>

      <div style={styles.card}>
        <div style={{ marginBottom: 8, color: "#334155", fontWeight: 600 }}>
          Топ‑5 по объёму (USDT)
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.thtd}>Тикер</th>
                <th style={styles.thtd}>Цена</th>
                <th style={styles.thtd}>24h %</th>
                <th style={styles.thtd}>24h Объём</th>
              </tr>
            </thead>
            <tbody>
              {top.map((t) => (
                <tr key={t.symbol}>
                  <td style={styles.thtd}>{t.symbol}</td>
                  <td style={styles.thtd}>{formatUSD(t.lastPrice)}</td>
                  <td
                    style={{
                      ...styles.thtd,
                      color: t.priceChangePercent >= 0 ? "#16a34a" : "#ef4444",
                    }}
                  >
                    {t.priceChangePercent.toFixed(2)}%
                  </td>
                  <td style={styles.thtd}>{formatUSD(t.quoteVolume)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ color: "#94a3b8", fontSize: 12, marginTop: 8 }}>
          Источник: Binance API. Интервал и вид графика можно менять сверху.
        </div>
      </div>
    </div>
  );
}