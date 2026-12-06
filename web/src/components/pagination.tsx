import { Jump } from "./portal";

export function Pagination({path,page,more,filters={}}:{path:string;page:number;more:boolean;filters?:Record<string,string>}) {
  const link = (number:number) => path + "?" + new URLSearchParams({...filters,page:String(number)}).toString();
  if (page === 1 && !more) return null;
  return <nav aria-label="Pagination">
    {page > 1 && <Jump href={link(page-1)}>Previous page</Jump>}
    <span className="portal-meta">Page {page}</span>
    {more && <Jump href={link(page+1)}>Next page</Jump>}
  </nav>;
}
