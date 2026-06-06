import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from '@/components/common/Layout'
import ChatPage from '@/components/chat/ChatPage'
import TasksPage from '@/components/tasks/TasksPage'
import NotesPage from '@/components/notes/NotesPage'
import CalendarPage from '@/components/calendar/CalendarPage'
import EmailPage from '@/components/email/EmailPage'
import SearchPage from '@/components/common/SearchPage'
import AutomationsPage from '@/components/automations/AutomationsPage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Navigate to="/chat" replace />} />
          <Route path="chat" element={<ChatPage />} />
          <Route path="tasks" element={<TasksPage />} />
          <Route path="notes" element={<NotesPage />} />
          <Route path="calendar" element={<CalendarPage />} />
          <Route path="email" element={<EmailPage />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="automations" element={<AutomationsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
