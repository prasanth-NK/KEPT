import Link from "next/link";
import DesignForm from "@/components/DesignForm";
import { requireStaff } from "@/lib/auth";
import { faceForShop } from "@/lib/cards/engine";
import { getShopAssets, shopAssetUrl } from "@/lib/design";
import { ensureSeed } from "@/lib/seed";
import CounterPageHeader from "@/components/counter/CounterPageHeader";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Card design · Kept",
  robots: { index: false, follow: false },
};

export default async function DesignPage() {
  await ensureSeed();
  const { staff, shop } = await requireStaff();
  const assets = await getShopAssets(shop.id);
  const face = faceForShop(shop);

  return (
    <>
      <CounterPageHeader
        eyebrow="Design"
        title="Card design"
        description="Pick the colours and add your logo and one photo of your shop. The card in Apple Wallet and Google Wallet uses them."
      />

      <DesignForm
        name={shop.name}
        reward={shop.reward}
        kind={face.kind}
        initialColors={shop.colors}
        initialLogoUrl={shopAssetUrl(shop, "logo", assets.logo)}
        initialPhotoUrl={shopAssetUrl(shop, "photo", assets.photo)}
        earned={face.earned}
        total={face.total}
        toGo={face.toGo}
        canEdit={staff.role === "owner" || staff.role === "manager"}
      />

      <p className="mt-5 text-[14px] leading-relaxed text-muted">
        The logo also goes on the Google Wallet card. Names, reward and stamp count
        stay on{" "}
        <Link
          href="/counter/shop"
          className="text-paper/80 underline decoration-line underline-offset-4 hover:text-paper"
        >
          Shop
        </Link>
        .
      </p>
    </>
  );
}
