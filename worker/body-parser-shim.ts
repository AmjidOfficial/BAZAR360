const noBodyParser = () => (_req: any, _res: any, next: any) => next();

const bodyParserShim = {
  json: noBodyParser,
  urlencoded: noBodyParser,
  raw: noBodyParser,
  text: noBodyParser
};

export const json = noBodyParser;
export const urlencoded = noBodyParser;
export const raw = noBodyParser;
export const text = noBodyParser;
export default bodyParserShim;
