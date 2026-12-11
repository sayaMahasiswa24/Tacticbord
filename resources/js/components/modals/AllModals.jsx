import React from 'react';
import RoleAssignModal from './RoleAssignModal';
import StyleModal from './StyleModal';
import RoleBrowserModal from './RoleBrowserModal';
import SaveTacticModal from './SaveTacticModal';
import LoadTacticModal from './LoadTacticModal';
import AIChatModal from './AIChatModal';
import ResetConfirmModal from './ResetConfirmModal';
import TutorialModal from './TutorialModal';

const AllModals = ({
  selectedPlayer, setSelectedPlayer, pendingRole, setPendingRole, setAssignedRoles,
  roleDuties, setRoleDuties,
  playerInstructions, setPlayerInstructions,
  activePhase, phasePins, onClearPhasePin,
  roster, setPlayers,
  isStyleModalOpen, setIsStyleModalOpen, applyStyle, activeStyleId, stylePresets,
  isBrowserOpen, setIsBrowserOpen, playerRoles,
  isSaveOpen, setIsSaveOpen, saveName, setSaveName, saveNote, setSaveNote, saveTacticToStorage,
  isLoadOpen, setIsLoadOpen, loadTacticFromStorage, deleteSaveFromStorage, allSaves = [],
  isAIChatOpen, setIsAIChatOpen, chatHistory, chatInput, setChatInput, chatBusy, sendChatMessage,
  isResetConfirmOpen, setIsResetConfirmOpen, doFullReset,
  isTutorialOpen, setIsTutorialOpen,
  aiAssistantEnabled = false
}) => {
  return (
    <>
      <RoleAssignModal
        key={selectedPlayer?.id ?? 'closed'}
        selectedPlayer={selectedPlayer}
        setSelectedPlayer={setSelectedPlayer}
        pendingRole={pendingRole}
        setPendingRole={setPendingRole}
        setAssignedRoles={setAssignedRoles}
        roleDuties={roleDuties}
        setRoleDuties={setRoleDuties}
        playerInstructions={playerInstructions}
        setPlayerInstructions={setPlayerInstructions}
        activePhase={activePhase}
        phasePins={phasePins}
        onClearPhasePin={onClearPhasePin}
        playerRoles={playerRoles}
        roster={roster}
        setPlayers={setPlayers}
      />
      <StyleModal
        isStyleModalOpen={isStyleModalOpen}
        setIsStyleModalOpen={setIsStyleModalOpen}
        applyStyle={applyStyle}
        activeStyleId={activeStyleId}
        stylePresets={stylePresets}
      />
      <RoleBrowserModal
        isBrowserOpen={isBrowserOpen}
        setIsBrowserOpen={setIsBrowserOpen}
        playerRoles={playerRoles}
      />
      <SaveTacticModal
        isSaveOpen={isSaveOpen}
        setIsSaveOpen={setIsSaveOpen}
        saveName={saveName}
        setSaveName={setSaveName}
        saveNote={saveNote}
        setSaveNote={setSaveNote}
        saveTacticToStorage={saveTacticToStorage}
      />
      <LoadTacticModal
        isLoadOpen={isLoadOpen}
        setIsLoadOpen={setIsLoadOpen}
        loadTacticFromStorage={loadTacticFromStorage}
        deleteSaveFromStorage={deleteSaveFromStorage}
        allSaves={allSaves}
      />
      {aiAssistantEnabled && (
        <AIChatModal
          isAIChatOpen={isAIChatOpen}
          setIsAIChatOpen={setIsAIChatOpen}
          chatHistory={chatHistory}
          chatInput={chatInput}
          setChatInput={setChatInput}
          chatBusy={chatBusy}
          sendChatMessage={sendChatMessage}
        />
      )}
      <ResetConfirmModal
        isResetConfirmOpen={isResetConfirmOpen}
        setIsResetConfirmOpen={setIsResetConfirmOpen}
        doFullReset={doFullReset}
      />
      <TutorialModal
        isTutorialOpen={isTutorialOpen}
        setIsTutorialOpen={setIsTutorialOpen}
      />
    </>
  );
};

export default AllModals;
