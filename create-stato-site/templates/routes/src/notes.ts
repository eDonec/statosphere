export interface Note {
  slug: string;
  title: string;
  summary: string;
  date: string;
  text: string[];
}

export const notes: Note[] = [
  {
    slug: "pages-are-files",
    title: "Pages are files",
    summary: "Each file in src/pages is an address.",
    date: "2026-03-14",
    text: [
      "The file about.tsx is the page /about/, and notes/index.tsx is /notes/. There is no table of routes to keep up to date.",
      "A layout wraps every page of its folder. The one in this site adds the header and the footer.",
    ],
  },
  {
    slug: "one-file-many-pages",
    title: "One file, many pages",
    summary: "A name in brackets stands for a value.",
    date: "2026-02-02",
    text: [
      "This page comes from notes/[slug].tsx. Its paths function lists the notes, and the build writes a page for each.",
      "Add a note to src/notes.ts and it gets a page and a place in the list. The first two are also on the home page.",
    ],
  },
  {
    slug: "links-are-checked",
    title: "Links are checked",
    summary: "A build stops at a link that leads nowhere.",
    date: "2026-01-20",
    text: [
      "The build knows every page it wrote, so it can tell when a link inside the site has no page behind it.",
      "Links are ordinary links. Following one loads a page of plain HTML.",
    ],
  },
];

export const noteEntries = notes.map(({ slug, title, summary }) => ({ title, text: summary, href: `/notes/${slug}/` }));
