import { WrenchScrewdriverIcon } from "@heroicons/react/24/outline";
import { PageHeader, type Crumb } from "@/components/ui";
import { ClusterLayout, type ClusterItem } from "./cluster-nav";

/** Placeholder for an admin section that is planned but not built yet. */
export function ComingSoon({
  title,
  description,
  phase,
  breadcrumbs,
  features,
  cluster,
}: {
  title: string;
  description: string;
  phase: string;
  breadcrumbs?: Crumb[];
  features: string[];
  cluster?: ClusterItem[];
}) {
  const body = (
    <section className="rounded-xl bg-white px-6 py-12 text-center shadow-sm ring-1 ring-gray-950/5">
      <div className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-primary-50 text-primary-600">
        <WrenchScrewdriverIcon className="size-6" />
      </div>
      <p className="text-base font-semibold text-gray-950">Being built in {phase}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-gray-500">This section is part of the build plan. It will include:</p>
      <ul className="mx-auto mt-4 grid max-w-xl gap-2 text-left text-sm text-gray-700 sm:grid-cols-2">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2 rounded-lg bg-gray-50 px-3 py-2">
            <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary-500" />
            {f}
          </li>
        ))}
      </ul>
    </section>
  );
  return (
    <>
      <PageHeader breadcrumbs={breadcrumbs} title={title} description={description} />
      {cluster ? <ClusterLayout items={cluster}>{body}</ClusterLayout> : body}
    </>
  );
}
