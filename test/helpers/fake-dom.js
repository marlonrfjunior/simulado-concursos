'use strict';

function createFakeElement(tag, props = {}, ...children) {
  const element = {
    tag,
    props: { ...props },
    children: [],
    hidden: false,
    listeners: {},
    get lastElementChild() { return this.children.at(-1); },
    append(...items) { this.children.push(...items.flat().filter(Boolean)); },
    replaceChildren(...items) { this.children = items.flat().filter(Boolean); },
    setAttribute(name, value) { this.props[name] = value; },
    addEventListener(name, callback) { this.listeners[name] = callback; },
    querySelector(selector) {
      const id = selector.startsWith('#') ? selector.slice(1) : null;
      const tagName = id ? null : selector.toLowerCase();
      const visit = (node) => {
        if (id && node.props?.id === id) return node;
        if (tagName && node.tag === tagName) return node;
        for (const child of node.children || []) {
          const found = visit(child);
          if (found) return found;
        }
        return null;
      };
      return visit(this);
    },
    scrollIntoView() {},
    focus() {}
  };
  element.children = children.flat().filter((child) => child != null && child !== false);
  if (props.text != null) element.textContent = String(props.text);
  return element;
}

function getTreeText(element) {
  return [element.textContent || '', ...(element.children || []).map(getTreeText)].join(' ');
}

module.exports = { createFakeElement, getTreeText };
