import { useNavigate } from 'react-router';
import { tChat } from '@/strings.chat';
import { Tabs } from '@/ui';

export type ChatTab = 'chats' | 'models' | 'playground';

const PATHS: Record<ChatTab, string> = {
  chats: '/chat',
  models: '/chat/models',
  playground: '/chat/playground',
};

/** The three views of the chat module (the `views` of their `PageHeader`): the way there and the way back are the same row. */
export function ChatTabs({ value }: { value: ChatTab }) {
  const navigate = useNavigate();
  return (
    <Tabs
      label={tChat.tabsLabel}
      value={value}
      options={[
        { value: 'chats', label: tChat.chats },
        { value: 'models', label: tChat.playground.headerModels },
        { value: 'playground', label: tChat.playground.headerPlayground },
      ]}
      onChange={(tab: ChatTab) => void navigate(PATHS[tab])}
    />
  );
}
