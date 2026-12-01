export async function load(url, context, nextLoad) {
  if (/\.(png|jpe?g|webp|gif|svg|woff2?)($|\?)/i.test(url)) {
    return {
      format: 'module',
      shortCircuit: true,
      source: `export default ${JSON.stringify(url)};`,
    };
  }
  return nextLoad(url, context);
}
