(function (root) {
  "use strict";

  /**
   * Normalize a project title into a comparison key for deduplication.
   * @param {string} name
   * @returns {string}
   */
  function projectKey(name) {
    if (typeof name !== "string") return "";
    return name.normalize("NFKC").trim().toLowerCase()
      .replace(/\s*[-\u2010-\u2015]\s*/g, "-").replace(/\s+/g, " ");
  }

  /**
   * Merge project entries by normalized name while preserving the fullest details and unique stack tags.
   * @param {Array<object>} [entries=[]]
   * @returns {Array<object>}
   */
  function mergeProjects(entries = []) {
    const byName = new Map();
    for (const entry of entries) {
      const name = entry?.name || entry?.title;
      if (typeof name !== "string" || !name.trim()) continue;
      const key = projectKey(name);
      if (!byName.has(key)) {
        byName.set(key, { ...entry, name: name.trim(), desc: "", stack: [] });
      }
      const project = byName.get(key);
      const desc = entry.desc || entry.description || entry.detail;
      const points = Array.isArray(entry.points) ? entry.points.filter(p => typeof p === "string" && p.trim()) : [];
      if (points.length) {
        project.points = [...new Set(points)];
        project.desc = project.points.join("\n");
      } else if (!project.points?.length && typeof desc === "string" && desc.trim().length > project.desc.length) {
        project.desc = desc.trim();
      }
      for (const field of ["status", "githubUrl", "liveUrl"]) {
        if (!project[field] && entry[field]) project[field] = entry[field];
      }
      const stack = entry.stack?.length ? entry.stack : entry.techStack;
      const tags = typeof stack === "string" ? stack.split(",") : stack;
      const known = new Set(project.stack.map(tag => tag.toLowerCase()));
      for (const tag of Array.isArray(tags) ? tags : []) {
        if (typeof tag !== "string" || !tag.trim()) continue;
        const value = tag.trim();
        if (!known.has(value.toLowerCase())) project.stack.push(value);
        known.add(value.toLowerCase());
      }
    }
    return [...byName.values()];
  }

  const api = { projectKey, mergeProjects };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ElevateProjects = api;
})(typeof window !== "undefined" ? window : globalThis);
