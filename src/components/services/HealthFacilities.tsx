import { useEffect, useState } from 'react';
import MapHillshade from '../ui/MapHillshade';
import { Map, MapControls, MapMarker, MarkerContent, useMap } from '../ui/map';
import { OCAMPO_MAP_CENTER } from '../../data/ocampoBarangayNames';
import {
  HEALTH_FACILITIES_SOURCE,
  ocampoHealthPlaces,
} from '../../data/ocampoHealthFacilities';
import { REPORT_MAP_STYLE } from '../../data/reportMapStyle';
import type { OcampoPlace } from '../../data/ocampoPlaces';

/** Places within this distance share one pin so markers do not stack. */
const PIN_GROUP_METERS = 60;

function metersBetween(a: OcampoPlace, b: OcampoPlace) {
  const lat = (((a.lat + b.lat) / 2) * Math.PI) / 180;
  const north = (a.lat - b.lat) * 111_320;
  const east = (a.lng - b.lng) * 111_320 * Math.cos(lat);
  return Math.hypot(north, east);
}

function pinGroups(places: OcampoPlace[]) {
  const groups: OcampoPlace[][] = [];
  for (const place of places) {
    const group = groups.find(items =>
      items.some(item => metersBetween(item, place) <= PIN_GROUP_METERS)
    );
    if (group) group.push(place);
    else groups.push([place]);
  }
  return groups.map(items => ({
    id: items.map(item => item.id).join('+'),
    places: items,
    lat: items.reduce((sum, item) => sum + item.lat, 0) / items.length,
    lng: items.reduce((sum, item) => sum + item.lng, 0) / items.length,
  }));
}

const facilityGroups = pinGroups(ocampoHealthPlaces);

/** Basemap POI labels repeat the facility name under our pin. */
function HideBasemapPois() {
  const { map, isLoaded } = useMap();

  useEffect(() => {
    if (!map || !isLoaded) return;
    const hide = () => {
      for (const layer of map.getStyle()?.layers ?? []) {
        if (!layer.id.startsWith('poi')) continue;
        if (map.getLayoutProperty(layer.id, 'visibility') === 'none') continue;
        map.setLayoutProperty(layer.id, 'visibility', 'none');
      }
    };
    hide();
    map.on('styledata', hide);
    return () => {
      map.off('styledata', hide);
    };
  }, [isLoaded, map]);

  return null;
}

function FitFacilities() {
  const { map, mapLib, isLoaded } = useMap();

  useEffect(() => {
    if (!map || !mapLib || !isLoaded) return;
    const bounds = new mapLib.LngLatBounds();
    for (const place of ocampoHealthPlaces) {
      bounds.extend([place.lng, place.lat]);
    }
    if (bounds.isEmpty()) return;
    const fit = () => {
      const wide = window.matchMedia(
        '(min-width: 720px) and (min-height: 640px)'
      ).matches;
      map.fitBounds(bounds, {
        padding: wide
          ? { top: 64, right: 48, bottom: 40, left: 48 }
          : { top: 24, right: 48, bottom: 36, left: 40 },
        duration: 0,
        maxZoom: 14,
      });
    };
    fit();
    map.on('resize', fit);
    return () => {
      map.off('resize', fit);
    };
  }, [isLoaded, map, mapLib]);

  return null;
}

function FlyToPlace({ place }: { place: OcampoPlace | null }) {
  const { map, isLoaded } = useMap();

  useEffect(() => {
    if (!map || !isLoaded || !place) return;
    map.flyTo({
      center: [place.lng, place.lat],
      zoom: Math.max(map.getZoom(), 15),
      duration: 650,
    });
  }, [isLoaded, map, place]);

  return null;
}

export default function HealthFacilities() {
  const [activeId, setActiveId] = useState<string | null>(null);
  const active =
    ocampoHealthPlaces.find(place => place.id === activeId) ?? null;

  return (
    <section
      aria-label="Places mapped in Ocampo"
      className="relative flex min-w-0 flex-col gap-2"
    >
      <ul className="z-10 flex snap-x gap-2 overflow-x-auto overscroll-x-contain pb-1 [@media(min-width:720px)_and_(min-height:640px)]:absolute [@media(min-width:720px)_and_(min-height:640px)]:inset-x-3 [@media(min-width:720px)_and_(min-height:640px)]:top-3 [@media(min-width:720px)_and_(min-height:640px)]:pb-0">
        {ocampoHealthPlaces.map(place => {
          const selected = place.id === activeId;
          return (
            <li key={place.id} className="shrink-0 snap-start">
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => setActiveId(place.id)}
                className={`min-h-11 whitespace-nowrap rounded-full border px-3 text-sm font-semibold shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
                  selected
                    ? 'border-primary-600 bg-primary-600 text-white'
                    : 'border-gray-200 bg-white text-gray-950'
                }`}
              >
                {place.name}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="relative h-64 overflow-hidden rounded-2xl border border-gray-200 sm:h-72 [@media(min-width:720px)_and_(min-height:640px)]:h-[min(36rem,calc(100svh-19rem))]">
        <Map
          className="h-full w-full"
          center={[OCAMPO_MAP_CENTER.lng, OCAMPO_MAP_CENTER.lat]}
          zoom={13}
          theme="light"
          styles={{ light: REPORT_MAP_STYLE, dark: REPORT_MAP_STYLE }}
        >
          <MapHillshade />
          <HideBasemapPois />
          <MapControls showZoom showCompass={false} />
          <FitFacilities />
          <FlyToPlace place={active} />
          {facilityGroups.map(group => {
            const selected = group.places.some(place => place.id === activeId);
            const shown =
              group.places.find(place => place.id === activeId) ??
              group.places[0];
            const Icon = shown.icon;
            return (
              <MapMarker
                key={group.id}
                longitude={group.lng}
                latitude={group.lat}
                anchor="center"
                onClick={() => setActiveId(shown.id)}
              >
                <MarkerContent>
                  <span
                    className={`flex size-8 items-center justify-center rounded-full text-white shadow-md ring-2 ring-white ${
                      shown.kind === 'center'
                        ? 'bg-primary-600'
                        : 'bg-emerald-600'
                    } ${selected ? 'scale-110' : ''}`}
                  >
                    <Icon aria-hidden="true" className="size-3.5" />
                  </span>
                </MarkerContent>
              </MapMarker>
            );
          })}
        </Map>
      </div>
      <p className="max-w-3xl text-xs leading-relaxed text-gray-500">
        Pins are approximate. Source: OpenStreetMap contributors, exported by
        the Humanitarian OpenStreetMap Team. GeoJSON dated{' '}
        {HEALTH_FACILITIES_SOURCE.fileDate}.{' '}
        <a
          href={HEALTH_FACILITIES_SOURCE.portal}
          className="underline hover:text-gray-700"
        >
          BetterGov dataset 35
        </a>
        {' · '}
        <a
          href={HEALTH_FACILITIES_SOURCE.hdx}
          className="underline hover:text-gray-700"
        >
          HDX
        </a>
        . Open Database License.
      </p>
    </section>
  );
}
