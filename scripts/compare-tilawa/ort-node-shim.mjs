// The app imports onnxruntime-react-native; on a Mac the same API comes from onnxruntime-node.
import { createRequire } from 'node:module';

const ort = createRequire(import.meta.url)('onnxruntime-node');
export const { InferenceSession, Tensor, env } = ort;
export default ort;
