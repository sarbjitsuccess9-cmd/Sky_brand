import { LinkTabs } from "../../components/AdminUI";

export function RolesTabs({ active }: { active: "roles" | "templates" | "panels" | "login-types" | "people" }) {
  return (
    <LinkTabs active={active} items={[
      { key: "roles", label: "Roles", href: "/admin/roles" },
      { key: "templates", label: "Role templates", href: "/admin/roles/templates" },
      { key: "people", label: "People & invites", href: "/admin/roles/people" },
      { key: "panels", label: "Panels", href: "/admin/roles/panels" },
      { key: "login-types", label: "Login types", href: "/admin/roles/login-types" },
    ]} />
  );
}
