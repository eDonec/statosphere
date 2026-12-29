type Values = Readonly<Record<string, unknown>>;

export const style = ({ style: own }: ElementCSSInlineStyle, values: Values, last?: Values): Values => {
  const names = Object.keys(values);
  if (last && names.every((name) => values[name] === last[name])) return last;
  for (const name of names) own.removeProperty(name);
  ["", "important"].forEach((flag) => {
    names.forEach((name) => {
      const value = values[name] ?? false;
      const [text, important] = String(value).split(/!(?=\s*important\s*$)/i) as [string, string?];
      if (value !== false && text && !important === !flag) own.setProperty(name, text, flag);
    });
  });
  return values;
};
