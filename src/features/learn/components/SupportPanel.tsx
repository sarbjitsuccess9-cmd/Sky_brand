import { Headphones, MessageCircle, PhoneCall, Users, Video } from "lucide-react";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";
import type { Course } from "../queries";

/** Help channels this course offers. Chats and call-backs go to staff team topic "course:<slug>" (Admin → Support). */
export function SupportPanel({ course, compact }: { course: Pick<Course, "slug" | "title" | "channels" | "support_schedule" | "kind">; compact?: boolean }) {
  const ch = course.channels;
  if (!ch.chat && !ch.voice && !ch.video && !ch.forum) return null;
  const topic = `course:${course.slug}`;
  return (
    <div className="rounded-3xl border border-line bg-white p-5" data-testid="support-panel">
      <p className="flex items-center gap-2 font-display text-[17px] font-bold"><Headphones className="size-4 text-brand" /> Help while you learn</p>
      <ul className="mt-3 flex flex-wrap gap-2 text-[12px] font-semibold text-muted">
        {ch.chat && <li className="inline-flex items-center gap-1.5 rounded-full bg-mist px-2.5 py-1"><MessageCircle className="size-3.5 text-brand" /> Live chat</li>}
        {ch.voice && <li className="inline-flex items-center gap-1.5 rounded-full bg-mist px-2.5 py-1"><PhoneCall className="size-3.5 text-brand" /> Voice call</li>}
        {ch.video && <li className="inline-flex items-center gap-1.5 rounded-full bg-mist px-2.5 py-1"><Video className="size-3.5 text-brand" /> Video call</li>}
        {ch.forum && <li className="inline-flex items-center gap-1.5 rounded-full bg-mist px-2.5 py-1"><Users className="size-3.5 text-brand" /> Q&amp;A forum</li>}
      </ul>
      {course.support_schedule && !compact && <p className="mt-3 text-[13px] leading-relaxed text-muted">{course.support_schedule}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {ch.chat && <LiveChatButton topic={topic} context={`the course “${course.title}”`} label="Chat with a mentor" />}
        {ch.voice && <CallbackButton topic={topic} context={`a voice call about “${course.title}”`} label="Request a voice call" />}
        {ch.video && <CallbackButton topic={topic} context={`a video call about “${course.title}”`} label="Book a video call" />}
      </div>
    </div>
  );
}
