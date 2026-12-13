import React, { useRef } from "react";
import { createRoot } from "react-dom/client";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  LineChart,
  Line,
  CartesianGrid
} from "recharts";

const roots = new Map();
const THRESHOLD = 24;
const OVERSCAN = 5;
const ANIMATION_MS = 1200;

function reducedMotion() {
  return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function placeFill(rank) {
  if (rank === 1) return "#d4a63a";
  if (rank === 2) return "#e6c56a";
  if (rank === 3) return "#c4a6f5";
  return "#3b1f6b";
}

function mount(key, el, node) {
  let slot = roots.get(key);
  if (!slot || slot.el !== el) {
    if (slot) slot.root.unmount();
    slot = { el: el, root: createRoot(el) };
    roots.set(key, slot);
  }
  slot.root.render(node);
}

function VirtualList(props) {
  const parentRef = useRef(null);
  const items = props.items || [];
  const enabled = items.length >= THRESHOLD;
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: function () { return parentRef.current; },
    estimateSize: function () { return props.estimate || 64; },
    overscan: OVERSCAN,
    enabled: enabled
  });
  if (!items.length) return null;
  if (!enabled) {
    return React.createElement("div", { className: "vlist-plain" }, items.map(function (item, index) {
      return React.createElement("div", { key: item.key || index }, props.renderItem(item));
    }));
  }
  const virtualRows = virtualizer.getVirtualItems();
  return React.createElement("div", { ref: parentRef, className: "vlist-scroll", role: "list" },
    React.createElement("div", { style: { height: virtualizer.getTotalSize(), position: "relative" } },
      virtualRows.map(function (vRow) {
        const item = items[vRow.index];
        return React.createElement("div", {
          key: vRow.key,
          "data-index": vRow.index,
          ref: virtualizer.measureElement,
          role: "listitem",
          style: {
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            transform: "translateY(" + vRow.start + "px)"
          }
        }, props.renderItem(item));
      })
    )
  );
}

function WeekRow(props) {
  const row = props.row;
  const name = row.href
    ? React.createElement("a", { href: row.href }, row.name)
    : React.createElement("span", null, row.name);
  return React.createElement("div", { className: row.mine ? "vrow mine" : "vrow" },
    React.createElement("span", { className: row.rank <= 3 ? "rank-mark podium" : "rank-mark" }, String(row.rank)),
    name,
    React.createElement("span", { className: "wide mute" }, row.nobility || "—"),
    React.createElement("b", null, row.pointsLabel)
  );
}

function AllyRow(props) {
  const row = props.row;
  return React.createElement("a", { className: row.inactive ? "vrow ally inactive" : "vrow ally", href: row.href },
    React.createElement("b", null, row.name),
    React.createElement("span", null, row.rank || "—"),
    React.createElement("span", null, row.power),
    React.createElement("span", null, row.infractions),
    row.week ? React.createElement("span", { className: "wide week-line" }, row.week) : null
  );
}

function TopChart(props) {
  const rows = props.rows || [];
  const animate = !reducedMotion();
  const height = Math.max(320, rows.length * 34);
  return React.createElement("div", { className: "recharts-host", style: { width: "100%", height: height } },
    React.createElement(ResponsiveContainer, { width: "100%", height: "100%" },
      React.createElement(BarChart, {
        layout: "vertical",
        data: rows,
        margin: { top: 8, right: 16, left: 8, bottom: 8 }
      },
        React.createElement(XAxis, { type: "number", hide: true }),
        React.createElement(YAxis, {
          type: "category",
          dataKey: "label",
          width: 132,
          tick: { fontSize: 12, fill: "currentColor" }
        }),
        React.createElement(Tooltip, {
          formatter: function (value, name, item) {
            const payload = item && item.payload;
            return [payload ? payload.pointsLabel : value, payload ? payload.name : name];
          }
        }),
        React.createElement(Bar, {
          dataKey: "points",
          radius: [0, 6, 6, 0],
          isAnimationActive: animate,
          animationDuration: ANIMATION_MS,
          animationEasing: "ease-out",
          animationBegin: 0
        }, rows.map(function (row) {
          return React.createElement(Cell, { key: row.rank, fill: placeFill(row.rank) });
        }))
      )
    )
  );
}

function SeriesChart(props) {
  const animate = !reducedMotion();
  return React.createElement("div", { className: "recharts-host", style: { width: "100%", height: 240 } },
    React.createElement(ResponsiveContainer, { width: "100%", height: "100%" },
      React.createElement(LineChart, { data: props.points, margin: { top: 8, right: 12, left: 0, bottom: 0 } },
        React.createElement(CartesianGrid, { strokeDasharray: "3 3", stroke: "currentColor", strokeOpacity: 0.25 }),
        React.createElement(XAxis, { dataKey: "date", tick: { fontSize: 12, fill: "currentColor" } }),
        React.createElement(YAxis, { tick: { fontSize: 12, fill: "currentColor" }, width: 56 }),
        React.createElement(Tooltip, { formatter: function (value) { return [props.format ? props.format(value) : value, props.label]; } }),
        React.createElement(Line, {
          type: "monotone",
          dataKey: "value",
          stroke: "#3b1f6b",
          strokeWidth: 2.5,
          dot: { r: 3, fill: "#d4a63a" },
          isAnimationActive: animate,
          animationDuration: ANIMATION_MS,
          animationEasing: "ease-out",
          animationBegin: 0
        })
      )
    )
  );
}

export function mountWeekly(el, rows) {
  mount("weekly", el, React.createElement(VirtualList, {
    items: rows,
    estimate: 56,
    renderItem: function (row) { return React.createElement(WeekRow, { row: row }); }
  }));
}

export function mountAllies(el, rows) {
  mount("allies", el, React.createElement(VirtualList, {
    items: rows,
    estimate: 88,
    renderItem: function (row) { return React.createElement(AllyRow, { row: row }); }
  }));
}

export function mountTop20(el, rows) {
  mount("top20", el, React.createElement(TopChart, { rows: rows }));
}

export function mountSeries(el, points, label, format) {
  mount("series", el, React.createElement(SeriesChart, { points: points, label: label, format: format }));
}
