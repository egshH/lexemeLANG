import { ActionForm,Field } from "@/components/forms";
import { Intro } from "@/components/portal";
import { panelUser } from "@/lib/admin";
import { setting } from "@/lib/db";
import { updateSetting } from "@/lib/manage-actions";

export const metadata = {title:"Site settings"};

export default async function Page() {
  await panelUser("settings.manage");
  const settings = await Promise.all([
    ["downloads_enabled","Downloads"],["allow_registration","New registrations"],
  ].map(async ([key,label]) => ({key,label,enabled:await setting(key) === true})));
  return <><Intro label="Administration" title="Site" accent="settings"/>
    {settings.map(({key,label,enabled}) => <section key={key} className="portal-row"><h2>{label}</h2>
      <p>Current state: {enabled ? "Enabled" : "Disabled"}</p>
      <ActionForm action={updateSetting} submit="Save setting" confirmation={"Change the availability of " + label.toLowerCase() + "?"}>
        <input type="hidden" name="key" value={key}/>
        <Field name="value" label="Availability" options={[["true","Enabled"],["false","Disabled"]]} defaultValue={String(enabled)}/>
      </ActionForm>
    </section>)}
  </>;
}

export const instant = false;
