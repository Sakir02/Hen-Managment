import React from 'react';
import { EmptyState } from '../components/ui/StateViews';

export const ChatsPlaceholderPage: React.FC = () => (
  <div>
    <h1 style={{ margin: '0 0 20px', fontSize: 24 }}>Private 1:1 Chats</h1>
    <EmptyState
      title="1:1 Admin–Staff Chat (Stage 7)"
      description="Private one-to-one text, voice note, and photo messaging between Admin and each cutting staff member will be enabled in Stage 7."
    />
  </div>
);
