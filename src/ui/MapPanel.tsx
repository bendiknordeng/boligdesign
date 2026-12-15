import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useActiveHome } from "../scene/useHome";
import { nearestOsloDistricts } from "../search/locations";
import { fetchNearbyPois, POI_CATEGORIES, POI_COLOR, type Poi, type PoiCategory } from "../search/pois";
import { Icon } from "./icons";

type BaseLayerId = "gray" | "topo" | "satellite";

const BASE_LAYERS: Record<BaseLayerId, { label: string; url: string; attribution: string; maxZoom: number }> = {
  gray: {
    label: "Kartverket",
    url: "https://cache.kartverket.no/v1/wmts/1.0.0/topograatone/default/webmercator/{z}/{y}/{x}.png",
    attribution: "© Kartverket · © OpenStreetMap",
    maxZoom: 19,
  },
  topo: {
    label: "Fargekart",
    url: "https://cache.kartverket.no/v1/wmts/1.0.0/topo/default/webmercator/{z}/{y}/{x}.png",
    attribution: "© Kartverket · © OpenStreetMap",
    maxZoom: 19,
  },
  satellite: {
    label: "Flyfoto",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "© Esri · © OpenStreetMap",
    maxZoom: 19,
  },
};

export function MapPanel({ onClose }: { onClose: () => void }) {
  const { entry, home } = useActiveHome();
  const loc = home?.location;
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const poiLayerRef = useRef<L.LayerGroup | null>(null);
  const markersRef = useRef<Map<string, L.CircleMarker>>(new Map());

  const [baseLayer, setBaseLayer] = useState<BaseLayerId>("gray");
  const [pois, setPois] = useState<Poi[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCats, setActiveCats] = useState<Set<PoiCategory>>(() => new Set(["grocery", "transit", "food", "park"]));
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const district = useMemo(() => (loc ? nearestOsloDistricts(loc, 1)[0] ?? null : null), [loc?.lat, loc?.lon]);

  // Hent hotspots rundt boligen
  useEffect(() => {
    if (!loc) return;
    let alive = true;
    setLoading(true);
    setError(null);
    fetchNearbyPois(loc.lat, loc.lon, 500)
      .then((list) => {
        if (!alive) return;
        setPois(list);
        setLoading(false);
      })
      .catch(() => {
        if (!alive) return;
        setError("Kunne ikke hente nærområde-hotspots nå.");
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [loc?.lat, loc?.lon]);

  // Opprett Leaflet-kartet
  useEffect(() => {
    if (!loc || !mapEl.current) return;
    const map = L.map(mapEl.current, {
      center: [loc.lat, loc.lon],
      zoom: 16,
      zoomControl: true,
    });
    mapRef.current = map;

    const cfg = BASE_LAYERS[baseLayer];
    tileRef.current = L.tileLayer(cfg.url, { attribution: cfg.attribution, maxZoom: cfg.maxZoom }).addTo(map);

    // 5 minutters gangradius (~375 m)
    L.circle([loc.lat, loc.lon], {
      radius: 375,
      color: "#1a1917",
      weight: 1,
      opacity: 0.35,
      dashArray: "4 5",
      fillColor: "#1a1917",
      fillOpacity: 0.03,
      interactive: false,
    }).addTo(map);

    // Boligmarkør
    const homeIcon = L.divIcon({
      className: "map-home-pin",
      html: `<div class="map-home-dot"></div>`,
      iconSize: [20, 20],
      iconAnchor: [10, 10],
    });
    L.marker([loc.lat, loc.lon], { icon: homeIcon, zIndexOffset: 1000 })
      .bindPopup(`<strong>${entry?.meta.name ?? "Boligen"}</strong>${district ? `<br/>${district.name}` : ""}`)
      .addTo(map);

    poiLayerRef.current = L.layerGroup().addTo(map);
    setTimeout(() => map.invalidateSize(), 60);

    return () => {
      markersRef.current.clear();
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      poiLayerRef.current = null;
    };
  }, [loc?.lat, loc?.lon, entry?.meta.name]);

  // Bytt bakgrunnskart
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    tileRef.current?.remove();
    const cfg = BASE_LAYERS[baseLayer];
    tileRef.current = L.tileLayer(cfg.url, { attribution: cfg.attribution, maxZoom: cfg.maxZoom }).addTo(map);
    tileRef.current.bringToBack();
  }, [baseLayer]);

  const visiblePois = useMemo(() => pois.filter((p) => activeCats.has(p.category)), [pois, activeCats]);

  // Tegn hotspot-markører
  useEffect(() => {
    const layer = poiLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    markersRef.current.clear();
    for (const p of visiblePois) {
      const color = POI_COLOR[p.category];
      const marker = L.circleMarker([p.lat, p.lon], {
        radius: p.id === selectedId ? 8 : 6,
        color: "#ffffff",
        weight: 2,
        fillColor: color,
        fillOpacity: 0.92,
      });
      marker.bindTooltip(`${p.name} · ${p.walkMin} min`, { direction: "top", offset: [0, -6] });
      marker.bindPopup(`<strong>${p.name}</strong><br/>${p.sublabel} · ${p.distance} m (~${p.walkMin} min gange)`);
      marker.on("click", () => setSelectedId(p.id));
      marker.addTo(layer);
      markersRef.current.set(p.id, marker);
    }
  }, [visiblePois, selectedId]);

  if (!loc || !entry) return null;

  const counts = new Map<PoiCategory, number>();
  for (const p of pois) counts.set(p.category, (counts.get(p.category) ?? 0) + 1);

  const toggleCat = (cat: PoiCategory) => {
    setActiveCats((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };

  const focusPoi = (p: Poi) => {
    setSelectedId(p.id);
    const map = mapRef.current;
    const marker = markersRef.current.get(p.id);
    if (map) map.flyTo([p.lat, p.lon], Math.max(map.getZoom(), 17), { duration: 0.45 });
    marker?.openPopup();
  };

  const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.lon}`;
  const streetViewUrl = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${loc.lat},${loc.lon}`;
  const norgeskartUrl = `https://norgeskart.no/#!?project=norgeskart&layers=1002&zoom=16&lat=${loc.lat}&lon=${loc.lon}&sok=${encodeURIComponent(entry.meta.name)}`;

  return (
    <div className="map-backdrop" onClick={onClose}>
      <section className="map-modal" data-panel="map" aria-label="Nabolagskart" onClick={(e) => e.stopPropagation()}>
        <div className="map-head">
          <div>
            <h2>{entry.meta.name}</h2>
            <div className="map-sub">
              {district ? `${district.name} · ` : ""}
              {loc.lat.toFixed(5)}, {loc.lon.toFixed(5)} · stiplet ring = 5 min gange
            </div>
          </div>
          <div className="map-head-right">
            <div className="map-layers" role="group" aria-label="Kartlag">
              {(Object.keys(BASE_LAYERS) as BaseLayerId[]).map((id) => (
                <button key={id} type="button" className={baseLayer === id ? "on" : ""} onClick={() => setBaseLayer(id)}>
                  {BASE_LAYERS[id].label}
                </button>
              ))}
            </div>
            <button type="button" className="ghost" onClick={onClose} aria-label="Lukk kart">
              <Icon.close />
            </button>
          </div>
        </div>

        <div className="map-body">
          <div className="map-canvas" ref={mapEl} />
          <aside className="map-side">
            <div className="sp-chips">
              {POI_CATEGORIES.map((c) => {
                const n = counts.get(c.id) ?? 0;
                const on = activeCats.has(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`map-cat ${on ? "on" : ""}`}
                    onClick={() => toggleCat(c.id)}
                  >
                    <span className="map-dot" style={{ background: c.color }} />
                    {c.label}
                    {n > 0 && <span className="map-count">{n}</span>}
                  </button>
                );
              })}
            </div>

            <div className="map-list">
              {loading && <p className="sp-note">Henter butikker, kollektiv og parker …</p>}
              {error && <p className="sp-error">{error}</p>}
              {!loading && !error && visiblePois.length === 0 && (
                <p className="sp-note">Ingen treff i valgte kategorier innen 500 m.</p>
              )}
              {visiblePois.slice(0, 45).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`map-item ${selectedId === p.id ? "on" : ""}`}
                  onClick={() => focusPoi(p)}
                >
                  <span className="map-dot" style={{ background: POI_COLOR[p.category] }} />
                  <span className="map-item-main">
                    <span className="map-item-name">{p.name}</span>
                    <span className="map-item-sub">{p.sublabel} · {p.distance} m</span>
                  </span>
                  <span className="map-item-min">{p.walkMin} min</span>
                </button>
              ))}
            </div>

            <div className="map-links">
              <a href={gmapsUrl} target="_blank" rel="noreferrer">Google Maps ↗</a>
              <a href={streetViewUrl} target="_blank" rel="noreferrer">Street View ↗</a>
              <a href={norgeskartUrl} target="_blank" rel="noreferrer">Norgeskart ↗</a>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
