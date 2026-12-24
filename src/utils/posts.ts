type Post = {
  url: string;
  frontmatter: {
    title: string;
    hash: string;
    description?: string;
    author: string;
    /** "YYYY/MM/DD", from git history (set by src/utils/RemarkPostDates.res). */
    date: string;
    /** Set only when the content changed after publishing. */
    updated?: string;
    tags: Array<string>;
    /** Keywords for the meta tag and JSON-LD; the tags stand in when absent. */
    keywords?: Array<string>;
    draft?: boolean;
  };
  /** The markdown body, without frontmatter (for the reading time). */
  rawContent: () => string;
};

export const getPosts = () =>
  Object.values(import.meta.glob<Post>("../pages/blogs/*.md", { eager: true }))
    .filter((p) => import.meta.env.DEV || !p.frontmatter?.draft)
    .sort(
      (a, b) =>
        new Date(b.frontmatter.date).getTime() -
        new Date(a.frontmatter.date).getTime(),
    );


/** A post's meta description, falling back to its title and tags. */
export const postDescription = (fm: { title: string; description?: string; tags: string[] }) =>
  fm.description || `${fm.title}. Topics: ${fm.tags.join(", ")}.`;
