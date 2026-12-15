import { GameDetailView } from "@/components/storefront/game-detail-view";

export default async function GameDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <GameDetailView slug={slug} />;
}
