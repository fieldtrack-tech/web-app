"use client";

import { useEffect, useRef } from "react";
import * as L from "leaflet";
import type { LocationPoint } from "@/types";
import { EmptyState } from "@/components/ui";

interface RouteMapProps {
  points: LocationPoint[];
  className?: string;
}

function MapView({ points, className = "h-64 w-full rounded-2xl" }: RouteMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current);
    map.current = instance;
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap contributors",
      className: "map-tiles",
    }).addTo(instance);
    return () => {
      instance.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const coordinates = points.map((point): L.LatLngTuple => [point.latitude, point.longitude]);
    if (coordinates.length === 1) {
      instance.setView(coordinates[0], 13);
      return;
    }

    const style = getComputedStyle(document.documentElement);
    const routeColor = style.getPropertyValue("--chart-line-primary").trim() || "#6366f1";
    const startColor = style.getPropertyValue("--chart-line-secondary").trim() || "#22c55e";
    const error = style.getPropertyValue("--error").trim();
    const route = L.layerGroup().addTo(instance);
    const line = L.polyline(coordinates, { color: routeColor, weight: 3, opacity: 0.85 }).addTo(route);
    const marker = { radius: 6, color: "#ffffff", weight: 2, fillOpacity: 1 };
    L.circleMarker(coordinates[0], { ...marker, fillColor: startColor }).addTo(route);
    L.circleMarker(coordinates[coordinates.length - 1], {
      ...marker,
      fillColor: error ? `hsl(${error})` : "#f87171",
    }).addTo(route);
    instance.fitBounds(line.getBounds(), { padding: [20, 20] });
    return () => { route.remove(); };
  }, [points]);

  return <div ref={container} className={className} />;
}

export function RouteMap(props: RouteMapProps) {
  return props.points.length ? <MapView {...props} /> : (
    <EmptyState
      title="No route data available"
      description="GPS location data is not available for this session."
    />
  );
}
