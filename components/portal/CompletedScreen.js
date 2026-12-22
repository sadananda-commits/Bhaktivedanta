import { CompletedTopicsTab } from './shared';

export default function CompletedScreen({ learnProgress, LMOD, ASSIGN_SUBJ, stepsFor, saveLearnProgress, setActiveAssignmentSubject, setActiveModuleId, setTab }) {
  return (
    <>
                <div className="main-top">
                  <div>
                    <div className="pg-h">Completed Topics</div>
                    <div className="pg-s">Topics you have finished — when you completed them and how long it took</div>
                  </div>
                </div>
                <CompletedTopicsTab
                  learnProgress={learnProgress}
                  learningModules={LMOD}
                  subjects={ASSIGN_SUBJ}
                  stepsFor={stepsFor}
                  saveLearnProgress={saveLearnProgress}
                  onRetake={(moduleId, subjectName) => {
                    setActiveAssignmentSubject(subjectName);
                    setActiveModuleId(moduleId);
                    setTab('assignments');
                  }}
                />
              </>
  );
}
