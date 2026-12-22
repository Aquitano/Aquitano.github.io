import type { CollectionEntry } from 'astro:content';

type Project = CollectionEntry<'work'>;

/** The projects by the stops they have on the home page. Neighbours that are marked `compact` share one. */
export function projectStops(work: Project[]) {
    const groups: Project[][] = [];

    for (const project of work) {
        const before = groups.at(-1);

        if (project.data.compact && before?.[0].data.compact) before.push(project);
        else groups.push([project]);
    }

    return groups.map((projects) => ({
        id: `project-${projects[0].id}`,
        label: projects.map(({ data }) => data.title).join(', '),
        projects,
    }));
}
