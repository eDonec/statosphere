// A side of a branch that is not shown stands in a template, which `querySelectorAll` does not enter.
export const deep = (scope: ParentNode, selector: string, isOwn: (element: Element) => boolean): Element[] =>
  [...scope.querySelectorAll(`${selector},template`)].flatMap((found) => (!isOwn(found) ? [] : found.matches(selector) ? [found] : deep((found as HTMLTemplateElement).content, selector, isOwn)));
