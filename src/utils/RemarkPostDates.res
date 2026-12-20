// Remark plugin: gives every blog post its published and updated dates from
// git history (PostDates), as frontmatter `date` and `updated`, so nothing
// downstream (the layout, the post list, RSS, llms.txt) reads a typed date.
// `updated` is set only when it is later than `date`, so the byline says
// "Updated" only for a post that changed after it was published.

type astroData = {frontmatter: dict<string>}
type fileData = {astro?: astroData}
type vfile = {path?: string, data: fileData}

let isPost = (path: string) =>
  path->String.includes("/src/pages/blogs/") && path->String.endsWith(".md")

let default = () => (_tree, file: vfile) =>
  switch (file.path, file.data.astro) {
  | (Some(path), Some({frontmatter})) if isPost(path) => {
      let {published, updated} = PostDates.forFile(path)
      frontmatter->Dict.set("date", published)
      if updated > published {
        frontmatter->Dict.set("updated", updated)
      } else {
        frontmatter->Dict.delete("updated")
      }
    }
  | _ => ()
  }
