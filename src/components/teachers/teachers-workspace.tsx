"use client";

import * as React from "react";
import { UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { TeacherFormDrawer } from "@/components/teachers/teacher-form";
import { TeachersFilters } from "@/components/teachers/teachers-filters";
import { TeachersTable } from "@/components/teachers/teachers-table";
import { Button } from "@/components/ui/button";
import type { PaginatedResult, Teacher } from "@/lib/data/types";
import type { TeacherFilters } from "@/lib/validation/teacher";

export interface TeachersWorkspaceProps {
  result: PaginatedResult<Teacher>;
  filters: TeacherFilters;
}

export function TeachersWorkspace({
  result,
  filters,
}: TeachersWorkspaceProps) {
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [editingTeacher, setEditingTeacher] = React.useState<Teacher | null>(
    null
  );

  const handleOpenAdd = () => {
    setEditingTeacher(null);
    setDrawerOpen(true);
  };

  const handleOpenEdit = (teacher: Teacher) => {
    setEditingTeacher(teacher);
    setDrawerOpen(true);
  };

  const handleResetFilters = () => {
    router.push("/teachers");
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Teachers"
        description="Directory of English teachers, contact phone numbers, taught CEFR classes, and payout methods."
        actions={
          <Button variant="primary" onClick={handleOpenAdd}>
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Add teacher
          </Button>
        }
      />

      <TeachersFilters
        filters={filters}
        shownCount={result.items.length}
        filteredTotal={result.total}
      />

      <TeachersTable
        result={result}
        filters={filters}
        onEditTeacher={handleOpenEdit}
        onAddTeacher={handleOpenAdd}
        onResetFilters={handleResetFilters}
      />

      <TeacherFormDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        teacher={editingTeacher}
      />
    </div>
  );
}
