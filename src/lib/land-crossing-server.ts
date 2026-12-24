import { crossingBetweenPoints, landmassesConnected } from '@/lib/landmass';
import { setCrossingComputer, setLandmassLinkComputer } from '@/lib/land-crossing';

setCrossingComputer(crossingBetweenPoints);
setLandmassLinkComputer(landmassesConnected);
