import { Baby, HeartPulse, Hospital, Pill } from 'lucide-react';
import type { OcampoPlace } from './ocampoPlaces';

/**
 * Ocampo rows from BetterGov dataset 35 (HOT OpenStreetMap health facilities).
 * Building pins are outline centroids. Pharmacy pins are OSM nodes.
 * Barangay for the rural health unit and lying-in stays with the DOH registry.
 */
export const ocampoHealthPlaces: OcampoPlace[] = [
  {
    id: 'rural-health-unit',
    name: 'Rural Health Unit',
    barangay: 'Poblacion West on the DOH registry',
    note: 'OSM way/1187560428. OpenStreetMap assigns this building to San Francisco.',
    lat: 13.556892,
    lng: 123.37235,
    kind: 'center',
    icon: HeartPulse,
    blurb: 'Mapped building beside the municipal hall.',
    precision: 'approximate',
  },
  {
    id: 'lying-in',
    name: 'Lying In Clinic',
    barangay: 'Poblacion West on the DOH registry',
    note: 'OSM way/1187560422. Same complex as the rural health unit.',
    lat: 13.557017,
    lng: 123.372304,
    kind: 'center',
    icon: Baby,
    blurb: 'Mapped beside the rural health unit.',
    precision: 'approximate',
  },
  {
    id: 'southstar-drug',
    name: 'Southstar Drug',
    barangay: 'San Francisco on OpenStreetMap',
    note: 'OSM node/11027437710. Private pharmacy, not the LGU pharmacy.',
    lat: 13.5591381,
    lng: 123.3766352,
    kind: 'spot',
    icon: Pill,
    blurb: 'Private pharmacy. Not the LGU pharmacy.',
    precision: 'approximate',
  },
  {
    id: 'tgp',
    name: 'TGP',
    barangay: 'San Francisco on OpenStreetMap',
    note: 'OSM node/11027437711. Private pharmacy, not the LGU pharmacy.',
    lat: 13.5591511,
    lng: 123.3763683,
    kind: 'spot',
    icon: Pill,
    blurb: 'Private pharmacy. Not the LGU pharmacy.',
    precision: 'approximate',
  },
  {
    id: 'ocampo-district-hospital',
    name: 'Ocampo District Hospital',
    barangay: 'Hanawan on OpenStreetMap',
    note: 'OSM way/1187256678. No bed count, phone, or DOH facility code in this file.',
    lat: 13.572312,
    lng: 123.41743,
    kind: 'center',
    icon: Hospital,
    blurb: 'Building outline in Hanawan. No bed count or phone in this file.',
    precision: 'approximate',
  },
];

export const HEALTH_FACILITIES_SOURCE = {
  portal: 'https://data.bettergov.ph/datasets/35',
  hdx: 'https://data.humdata.org/dataset/hotosm_phl_health_facilities',
  fileDate: '16 November 2026',
} as const;
