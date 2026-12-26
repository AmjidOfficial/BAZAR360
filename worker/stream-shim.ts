import * as nodeStream from "node:stream";

export const Stream = nodeStream.Stream;
export const Readable = nodeStream.Readable;
export const Writable = nodeStream.Writable;
export const Duplex = nodeStream.Duplex;
export const Transform = nodeStream.Transform;
export const PassThrough = nodeStream.PassThrough;
export const pipeline = nodeStream.pipeline;
export const finished = nodeStream.finished;
export const promises = nodeStream.promises;
export default nodeStream;
