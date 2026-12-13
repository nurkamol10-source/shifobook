import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ClinicsService {
  constructor(private readonly prisma: PrismaService) {}

  async listAll() {
    const clinics = await this.prisma.clinic.findMany({
      include: {
        branches: {
          include: {
            doctors: {
              select: {
                id: true,
                fullName: true,
                specialtySlug: true,
              },
            },
          },
        },
      },
    });

    return clinics.map((clinic) => ({
      id: clinic.id,
      slug: clinic.slug,
      name: {
        uz: clinic.nameUz,
        ru: clinic.nameRu,
        en: clinic.nameUz,
      },
      isVerified: clinic.isVerified,
      rating: 0,
      reviewCount: 0,
      address: {
        uz: clinic.branches[0]?.addressUz ?? '',
        ru: clinic.branches[0]?.addressRu ?? '',
        en: clinic.branches[0]?.addressUz ?? '',
      },
      phone: clinic.branches[0]?.phone ?? clinic.phone,
      workingHours: '',
      isVerified: clinic.isVerified,
      branches: clinic.branches.map((branch) => ({
        id: branch.id,
        name: {
          uz: branch.nameUz,
          ru: branch.nameRu,
          en: branch.nameUz,
        },
        district: branch.district,
        metroStation: branch.metroStation,
        address: {
          uz: branch.addressUz,
          ru: branch.addressRu,
          en: branch.addressUz,
        },
        phone: branch.phone,
      })),
      services: [],
    }));
  }
}
