import { useState } from 'react';
import { Button, Modal } from 'antd';
import { useNavigate } from 'react-router-dom';
import api from '../../api';
import { modalStyles } from '../../components/modalStyles';
import { API_ENDPOINTS } from '../../config/api';
import { InspectionType } from '../../types/api';
import type { CombinedTask, InspectionRecordDto, Property } from '../../types/api';
import type { Tenancy } from '../../types/propertyHub';
import { inspectionFor, isPlanned, newTaskLink, type InspectionPlan } from './planInspection';
import { formatDay } from './tenancyText';

const isNeeded = async (plan: InspectionPlan, propertyId: number) => {
  try {
    const [property, tasks, records] = await Promise.all([
      api.get<Property>(`${API_ENDPOINTS.properties}/${propertyId}`),
      api.get<CombinedTask[]>(API_ENDPOINTS.inspectionTasks),
      api.get<InspectionRecordDto[]>(API_ENDPOINTS.inspectionRecords, { params: { propertyId } }),
    ]);
    return property.data.isActive !== false && !isPlanned(plan, propertyId, tasks.data, records.data);
  } catch {
    // The form for the task shows what is planned already, so asking once too often does no harm.
    return true;
  }
};

/** After a tenancy is saved: asks whether to plan the move-in or move-out inspection. It never adds a task itself. */
export function useInspectionOffer() {
  const navigate = useNavigate();
  const [offer, setOffer] = useState<{ propertyId: number; plan: InspectionPlan } | null>(null);

  const offerInspection = async (before: Tenancy | null, saved: Tenancy) => {
    const plan = inspectionFor(before, saved);
    if (plan && await isNeeded(plan, saved.propertyId)) setOffer({ propertyId: saved.propertyId, plan });
  };

  const isMoveIn = offer?.plan.type === InspectionType.MoveIn;
  const name = isMoveIn ? 'move-in' : 'move-out';
  const question = offer && (
    <Modal
      title={`Plan the ${name} inspection?`}
      open
      onCancel={() => setOffer(null)}
      styles={modalStyles}
      footer={
        <div className="modal-footer">
          <Button onClick={() => setOffer(null)}>Not now</Button>
          <Button type="primary" onClick={() => navigate(newTaskLink(offer.propertyId, offer.plan))}>Choose a time</Button>
        </div>
      }
    >
      <p>
        The tenancy is saved{offer.plan.day && ` and ${isMoveIn ? 'starts' : 'ends'} on ${formatDay(offer.plan.day)}`}.
        {' '}No {name} inspection is planned yet.
      </p>
    </Modal>
  );
  return { question, offerInspection };
}
