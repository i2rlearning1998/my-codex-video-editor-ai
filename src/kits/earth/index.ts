import { dust } from './dust';
import { noonCompare } from './noon-compare';
import { routeMeasure } from './route-measure';
import { sliceCircle } from './slice-circle';
import { sunScale } from './sun-scale';
import { wellBeam } from './well-beam';
import { angleProof } from './angle-proof';
import { earthGlobe } from './earth-globe';
import { flatMap } from './flat-map';
import { inkMark } from './ink-mark';
import { limbDiagram } from './limb-diagram';
import { stickDiagram } from './stick-diagram';
import { softPanel } from './soft-panel';
import { sunEarth } from './sun-earth';
export {
  angleProof,
  dust,
  noonCompare,
  routeMeasure,
  sliceCircle,
  sunScale,
  wellBeam,
  earthGlobe,
  flatMap,
  inkMark,
  limbDiagram,
  softPanel,
  stickDiagram,
  sunEarth,
};
/** Teaching graphics: real coastlines, hand-drawn marks, geometry. */
export const graphicsBlocks = Object.freeze([
  earthGlobe,
  angleProof,
  dust,
  noonCompare,
  routeMeasure,
  sliceCircle,
  sunScale,
  wellBeam,
  flatMap,
  inkMark,
  stickDiagram,
  sunEarth,
  limbDiagram,
  softPanel,
]);

import { registerBlockKit } from '../../blocks/kits';

/** Style kit 1: the Earth and Eratosthenes teaching graphics. */
export const EARTH_KIT_ID = 'style-kit-1-earth';
export const EARTH_KIT = {
  id: EARTH_KIT_ID,
  name: { en: 'Earth and Eratosthenes', hi: 'पृथ्वी और एराटोस्थनीज़' },
  blocks: graphicsBlocks,
} as const;
/** Registers the kit with the editor. Returns a function that removes it. */
export const registerEarthKit = (): (() => void) =>
  registerBlockKit(EARTH_KIT_ID, graphicsBlocks);
