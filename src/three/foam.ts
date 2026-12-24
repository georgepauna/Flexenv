// The picture that foam, spray and the crusts of thicker liquids are cut from. Each channel is evened out: over a number lies
// as much of the picture as that number says, so a shader that wants a third of the water white asks for what is over two thirds.
import * as THREE from 'three';
import { FOAM, foamPicture } from '../paint/water';

let made: THREE.DataTexture | undefined;
/** Made once for the page. Red: lace, the walls between bubbles last to go. Green: small bubbles. Blue: soft blots. Alpha: threads that hang down it. */
export function foamMap(): THREE.DataTexture {
  if (made) return made;
  made = new THREE.DataTexture(foamPicture() as Uint8Array<ArrayBuffer>, FOAM, FOAM);
  (made.wrapS = made.wrapT = THREE.RepeatWrapping), (made.generateMipmaps = true), (made.minFilter = THREE.LinearMipmapLinearFilter), (made.magFilter = THREE.LinearFilter), (made.anisotropy = 4), (made.needsUpdate = true);
  return made;
}
