// Import only the drei helpers we use. The full drei entry bundle is large, and on some
// Windows machines antivirus removes Vite's pre-bundled copy, which blanks the dev page.
export { Environment } from '@react-three/drei/core/Environment';
export { Lightformer } from '@react-three/drei/core/Lightformer';
export { OrbitControls } from '@react-three/drei/core/OrbitControls';
export { Html } from '@react-three/drei/web/Html';
