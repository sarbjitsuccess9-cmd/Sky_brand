import { getAds, getPlaylist } from "../queries";
import { AdSlots, WelcomeVideoPanel } from "./MemberMediaClient";

/** Dashboard block: welcome video series + ad slots. Self-contained: fetches its own data. */
export async function MemberMediaHero({ memberId }: { memberId: number }) {
  const [playlist, ads] = await Promise.all([getPlaylist(memberId), getAds(memberId)]);
  return (
    <>
      {playlist.videos.length > 0 && <WelcomeVideoPanel initial={playlist} />}
      <AdSlots ads={ads} />
    </>
  );
}
