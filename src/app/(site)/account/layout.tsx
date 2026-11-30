import { AccountNav } from "@/features/shop/components/AccountNav";

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="wrap pb-20 pt-6 sm:pt-10">
      <AccountNav />
      <div className="mt-6">{children}</div>
    </div>
  );
}
