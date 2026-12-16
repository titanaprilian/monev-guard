import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { HowItWorksSteps } from '@/modules/onboarding';

export function HowItWorksDialog() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          How it works
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>How it works</DialogTitle>
          <DialogDescription>
            Three steps take you from a blank timecard to tonight’s stamped
            check-in.
          </DialogDescription>
        </DialogHeader>
        <HowItWorksSteps headingLevel="h3" />
      </DialogContent>
    </Dialog>
  );
}
